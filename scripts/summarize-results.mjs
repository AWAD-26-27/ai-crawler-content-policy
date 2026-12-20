import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const RUNS_DIR = path.resolve('results/runs');
const RESULTS_DIR = path.resolve('results');
const MODES = ['A', 'B', 'C', 'C-control'];
const GROUPS = ['valid_user', 'authorized_crawler', 'unpaid_listed', 'unpaid_unlisted'];

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function stats(values) {
  return {
    median: Number(median(values).toFixed(4)),
    min: Number(Math.min(...values).toFixed(4)),
    max: Number(Math.max(...values).toFixed(4)),
  };
}

async function readJsonl(filePath) {
  const raw = await readFile(filePath, 'utf8');
  return raw
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

async function main() {
  const entries = await readdir(RUNS_DIR, { withFileTypes: true });
  const roundDirs = entries
    .filter((e) => e.isDirectory() && e.name.startsWith('round-'))
    .map((e) => e.name)
    .sort();

  const validRounds = [];

  for (const roundName of roundDirs) {
    const dir = path.join(RUNS_DIR, roundName);
    const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8'));
    if (!meta.valid_round) continue;

    const runnerLogs = await readJsonl(path.join(dir, 'runner.jsonl'));
    const serverLogs = await readJsonl(path.join(dir, 'server-access.jsonl'));

    // Reconcile 1-to-1 by (run_id, mode, request_id)
    const serverMap = new Map();
    for (const s of serverLogs) {
      serverMap.set(`${s.run_id}|${s.mode}|${s.request_id}`, s);
    }

    let reconciled = 0;
    for (const r of runnerLogs) {
      const s = serverMap.get(`${r.run_id}|${r.mode}|${r.request_id}`);
      if (s && s.status === r.status && s.completed) {
        reconciled++;
      }
    }
    if (reconciled !== 4000) {
      console.warn(`Skipping ${roundName}: reconciled ${reconciled}/4000`);
      continue;
    }

    const byMode = {};
    for (const mode of MODES) {
      const rows = runnerLogs.filter((r) => r.mode === mode);
      const unpaid = rows.filter((r) => r.group === 'unpaid_listed' || r.group === 'unpaid_unlisted');
      const valid = rows.filter((r) => r.group === 'valid_user' || r.group === 'authorized_crawler');

      const unpaidBlocked = unpaid.filter((r) => !r.content_received).length;
      const totalBytes = rows.reduce((acc, r) => acc + r.total_bytes, 0);
      const unpaidBytes = unpaid.reduce((acc, r) => acc + r.total_bytes, 0);
      const validP95 = percentile(
        valid.map((r) => r.latency_ms),
        95
      );

      const groups = {};
      for (const g of GROUPS) {
        const gRows = rows.filter((r) => r.group === g);
        const received = gRows.filter((r) => r.content_received).length;
        const rejected = gRows.length - received;
        groups[g] = {
          total: gRows.length,
          received,
          rejected,
          receipt_rate_pct: Number(((received / gRows.length) * 100).toFixed(2)),
        };
      }

      byMode[mode] = {
        unpaid_blocked: unpaidBlocked,
        unpaid_block_rate_pct: Number(((unpaidBlocked / 500) * 100).toFixed(2)),
        total_mb: Number((totalBytes / (1024 * 1024)).toFixed(4)),
        unpaid_mb: Number((unpaidBytes / (1024 * 1024)).toFixed(4)),
        valid_p95_ms: Number(validP95.toFixed(3)),
        groups,
      };
    }

    // Verify C vs C-control pair status and content_id match
    const cRows = new Map(runnerLogs.filter((r) => r.mode === 'C').map((r) => [r.request_id, r]));
    const ctrlRows = runnerLogs.filter((r) => r.mode === 'C-control');
    let pairMismatches = 0;
    for (const ctrl of ctrlRows) {
      const c = cRows.get(ctrl.request_id);
      if (!c || c.status !== ctrl.status || c.content_id !== ctrl.content_id) {
        pairMismatches++;
      }
    }

    const baseTotalMb = byMode.A.total_mb;
    const baseUnpaidMb = byMode.A.unpaid_mb;

    validRounds.push({
      run_id: meta.run_id,
      mode_order: meta.mode_order,
      pair_mismatches: pairMismatches,
      b_block_rate_pct: byMode.B.unpaid_block_rate_pct,
      c_block_rate_pct: byMode.C.unpaid_block_rate_pct,
      c_minus_b_pp: Number((byMode.C.unpaid_block_rate_pct - byMode.B.unpaid_block_rate_pct).toFixed(2)),
      c_total_saved_mb: Number((baseTotalMb - byMode.C.total_mb).toFixed(4)),
      c_unpaid_saved_mb: Number((baseUnpaidMb - byMode.C.unpaid_mb).toFixed(4)),
      c_valid_p95_ms: byMode.C.valid_p95_ms,
      ctrl_valid_p95_ms: byMode['C-control'].valid_p95_ms,
      c_minus_ctrl_p95_ms: Number((byMode.C.valid_p95_ms - byMode['C-control'].valid_p95_ms).toFixed(3)),
      by_mode: byMode,
    });
  }

  const aggregate = {
    valid_round_count: validRounds.length,
    b_block_rate_pct: stats(validRounds.map((r) => r.b_block_rate_pct)),
    c_block_rate_pct: stats(validRounds.map((r) => r.c_block_rate_pct)),
    c_minus_b_pp: stats(validRounds.map((r) => r.c_minus_b_pp)),
    c_total_saved_mb: stats(validRounds.map((r) => r.c_total_saved_mb)),
    c_unpaid_saved_mb: stats(validRounds.map((r) => r.c_unpaid_saved_mb)),
    c_valid_p95_ms: stats(validRounds.map((r) => r.c_valid_p95_ms)),
    ctrl_valid_p95_ms: stats(validRounds.map((r) => r.ctrl_valid_p95_ms)),
    c_minus_ctrl_p95_ms: stats(validRounds.map((r) => r.c_minus_ctrl_p95_ms)),
  };

  await writeFile(
    path.join(RESULTS_DIR, 'summary.json'),
    JSON.stringify({ aggregate, rounds: validRounds }, null, 2) + '\n',
    'utf8'
  );

  const mdLines = [
    '# Benchmark Results Summary',
    '',
    `Valid rounds: **${validRounds.length}**`,
    '',
    '## Aggregate (Median / Min–Max)',
    '',
    '| Metric | Median | Min | Max |',
    '| --- | ---: | ---: | ---: |',
    `| B Unpaid Block Rate (%) | ${aggregate.b_block_rate_pct.median} | ${aggregate.b_block_rate_pct.min} | ${aggregate.b_block_rate_pct.max} |`,
    `| C Unpaid Block Rate (%) | ${aggregate.c_block_rate_pct.median} | ${aggregate.c_block_rate_pct.min} | ${aggregate.c_block_rate_pct.max} |`,
    `| C − B Block Rate Diff (pp) | ${aggregate.c_minus_b_pp.median} | ${aggregate.c_minus_b_pp.min} | ${aggregate.c_minus_b_pp.max} |`,
    `| C Total HTTP Bytes Saved vs A (MB) | ${aggregate.c_total_saved_mb.median} | ${aggregate.c_total_saved_mb.min} | ${aggregate.c_total_saved_mb.max} |`,
    `| C Unpaid HTTP Bytes Saved vs A (MB) | ${aggregate.c_unpaid_saved_mb.median} | ${aggregate.c_unpaid_saved_mb.min} | ${aggregate.c_unpaid_saved_mb.max} |`,
    `| C Valid 500 p95 (ms) | ${aggregate.c_valid_p95_ms.median} | ${aggregate.c_valid_p95_ms.min} | ${aggregate.c_valid_p95_ms.max} |`,
    `| C-control Valid 500 p95 (ms) | ${aggregate.ctrl_valid_p95_ms.median} | ${aggregate.ctrl_valid_p95_ms.min} | ${aggregate.ctrl_valid_p95_ms.max} |`,
    `| C − C-control p95 Diff (ms) | ${aggregate.c_minus_ctrl_p95_ms.median} | ${aggregate.c_minus_ctrl_p95_ms.min} | ${aggregate.c_minus_ctrl_p95_ms.max} |`,
    '',
    '## Per-Round Results',
    '',
    '| Round | Order | B Block (%) | C Block (%) | C−B (pp) | Total Saved (MB) | Unpaid Saved (MB) | C p95 (ms) | Ctrl p95 (ms) | C−Ctrl p95 (ms) | Pair Mismatches |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...validRounds.map(
      (r) =>
        `| ${r.run_id} | ${r.mode_order.join('→')} | ${r.b_block_rate_pct} | ${r.c_block_rate_pct} | ${r.c_minus_b_pp} | ${r.c_total_saved_mb} | ${r.c_unpaid_saved_mb} | ${r.c_valid_p95_ms} | ${r.ctrl_valid_p95_ms} | ${r.c_minus_ctrl_p95_ms} | ${r.pair_mismatches} |`
    ),
    '',
  ];

  await writeFile(path.join(RESULTS_DIR, 'SUMMARY.md'), mdLines.join('\n'), 'utf8');
  console.log(`Summarized ${validRounds.length} valid rounds to results/SUMMARY.md and results/summary.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

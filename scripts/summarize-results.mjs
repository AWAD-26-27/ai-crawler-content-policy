import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const modes = ['A', 'B', 'C', 'C-control'];
const groups = {
  valid_user: 400,
  authorized_crawler: 100,
  unpaid_listed: 300,
  unpaid_unlisted: 200,
};
const unpaidGroups = new Set(['unpaid_listed', 'unpaid_unlisted']);
const allowedStatuses = new Set([200, 403, 402]);

function ordered(values) {
  return [...values].sort((a, b) => a - b);
}

function stats(values) {
  if (!values.length) return null;
  const sorted = ordered(values);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return { median, min: sorted[0], max: sorted.at(-1) };
}

async function readJsonl(file) {
  return (await readFile(file, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
}

function byRequest(rows, runId, source) {
  const indexed = new Map();
  for (const row of rows) {
    const key = `${row.mode}/${row.request_id}`;
    if (row.run_id !== runId || !modes.includes(row.mode) || !row.request_id || indexed.has(key)) {
      throw new Error(`${source}: unexpected or duplicate request ${key}`);
    }
    indexed.set(key, row);
  }
  return indexed;
}

function validateRound(runId, server, runner) {
  const serverIndex = byRequest(server, runId, 'server');
  byRequest(runner, runId, 'runner');
  const baseline = new Map(runner.filter((row) => row.mode === 'A').map((row) => [row.request_id, row]));
  const gate = new Map(runner.filter((row) => row.mode === 'C').map((row) => [row.request_id, row]));
  if (server.length !== 4000 || runner.length !== 4000) {
    throw new Error(`expected 4,000 requests per log, received ${server.length}/${runner.length}`);
  }
  for (const row of runner) {
    const key = `${row.mode}/${row.request_id}`;
    const actual = serverIndex.get(key);
    if (!actual || !actual.completed || actual.status !== row.status || actual.article_id !== row.article_id ||
        row.error !== null || !allowedStatuses.has(row.status)) {
      throw new Error(`failed or unreconciled request ${key} (status ${row.status})`);
    }
    const reference = baseline.get(row.request_id);
    if (!reference || row.group !== reference.group || row.article_id !== reference.article_id ||
        !Object.hasOwn(groups, row.group) || typeof row.body_sha256 !== 'string' || typeof row.content_received !== 'boolean' ||
        ![row.total_bytes, row.header_bytes, row.body_bytes].every(Number.isSafeInteger) ||
        row.total_bytes !== row.header_bytes + row.body_bytes || row.header_bytes <= 0 || row.body_bytes < 0 ||
        !Number.isFinite(row.latency_ms) || row.latency_ms < 0) {
      throw new Error(`invalid fixture or metrics for ${key}`);
    }
    const denied = row.status === 403 || row.status === 402;
    if (reference.status !== 200 || !reference.content_received ||
        row.content_received === denied || (denied && row.body_sha256 === reference.body_sha256) ||
        (!denied && (row.body_sha256 !== reference.body_sha256 || row.content_id !== row.article_id)) ||
        (row.mode === 'A' && denied) || (row.status === 403 && row.mode !== 'B') ||
        (row.status === 402 && row.mode !== 'C' && row.mode !== 'C-control')) {
      throw new Error(`unexpected article content or policy status for ${key}`);
    }
    if (row.mode === 'C-control') {
      const pair = gate.get(row.request_id);
      if (!pair || pair.status !== row.status || pair.content_id !== row.content_id || pair.body_sha256 !== row.body_sha256) {
        throw new Error(`C/C-control status, content ID or body mismatch for ${row.request_id}`);
      }
    }
  }
  for (const mode of modes) {
    const rows = runner.filter((row) => row.mode === mode);
    if (rows.length !== 1000 || Object.entries(groups).some(([group, count]) => rows.filter((row) => row.group === group).length !== count)) {
      throw new Error(`unexpected group counts in ${mode}`);
    }
  }
}

function modeMetrics(rows) {
  const unpaid = rows.filter((row) => unpaidGroups.has(row.group));
  const valid = rows.filter((row) => !unpaidGroups.has(row.group));
  const crawler = rows.filter((row) => row.group !== 'valid_user');
  const mb = (records) => records.reduce((total, row) => total + row.total_bytes, 0) / 1_000_000;
  const p95 = ordered(valid.map((row) => row.latency_ms))[Math.ceil(valid.length * 0.95) - 1];
  return {
    unpaid_blocked: unpaid.filter((row) => row.status === 403 || row.status === 402).length,
    total_mb: mb(rows),
    unpaid_mb: mb(unpaid),
    crawler_mb: mb(crawler),
    crawler_request_pct: 100 * crawler.length / rows.length,
    valid_p95_ms: p95,
    groups: Object.fromEntries(Object.keys(groups).map((group) => {
      const groupRows = rows.filter((row) => row.group === group);
      const received = groupRows.filter((row) => row.content_received).length;
      return [group, { total: groupRows.length, received, rejected: groupRows.length - received, receipt_rate_pct: 100 * received / groupRows.length }];
    })),
  };
}

function roundMetrics(meta, rows) {
  const byMode = Object.fromEntries(modes.map((mode) => [mode, modeMetrics(rows.filter((row) => row.mode === mode))]));
  const { A, B, C, 'C-control': control } = byMode;
  const gateDeltas = (baseline) => ({
    block_gain_pp: (C.unpaid_blocked - baseline.unpaid_blocked) / 5,
    total_saved_mb: baseline.total_mb - C.total_mb,
    unpaid_saved_mb: baseline.unpaid_mb - C.unpaid_mb,
  });
  return {
    run_id: meta.run_id,
    mode_order: meta.mode_order,
    by_mode: byMode,
    c_vs_a: gateDeltas(A),
    c_vs_b: gateDeltas(B),
    c_minus_ctrl_p95_ms: C.valid_p95_ms - control.valid_p95_ms,
  };
}

export async function summarizeResults(resultsDir) {
  const manifest = JSON.parse(await readFile(path.join(resultsDir, 'manifest.json'), 'utf8'));
  const ids = manifest.round_ids;
  if (!Array.isArray(ids) || !ids.length || ids.some((id) => !/^round-\d+$/.test(id)) || new Set(ids).size !== ids.length) {
    throw new Error('Invalid benchmark manifest');
  }
  const rounds = [];
  const rejected = [];
  for (const runId of ids) {
    const dir = path.join(resultsDir, 'runs', runId);
    try {
      const [rawMeta, runner, server] = await Promise.all([
        readFile(path.join(dir, 'meta.json'), 'utf8'),
        readJsonl(path.join(dir, 'runner.jsonl')),
        readJsonl(path.join(dir, 'server-access.jsonl')),
      ]);
      const meta = JSON.parse(rawMeta);
      if (meta.run_id !== runId || meta.batch_id !== manifest.batch_id) throw new Error('round metadata does not match manifest');
      validateRound(runId, server, runner);
      rounds.push(roundMetrics(meta, runner));
    } catch (error) {
      console.warn(`Rejected ${runId}: ${error.message}`);
      rejected.push({ run_id: runId, reason: error.message });
    }
  }

  const aggregate = {
    valid_round_count: rounds.length,
    by_mode: Object.fromEntries(modes.map((mode) => [mode, {
      unpaid_block_rate_pct: stats(rounds.map((round) => round.by_mode[mode].unpaid_blocked / 5)),
      ...Object.fromEntries(['total_mb', 'unpaid_mb', 'crawler_mb', 'crawler_request_pct', 'valid_p95_ms'].map((key) => [key, stats(rounds.map((round) => round.by_mode[mode][key]))])),
    }])),
    ...Object.fromEntries(['c_vs_a', 'c_vs_b'].map((comparison) => [comparison, Object.fromEntries(
      ['block_gain_pp', 'total_saved_mb', 'unpaid_saved_mb'].map((key) => [key, stats(rounds.map((round) => round[comparison][key]))]),
    )])),
    c_minus_ctrl_p95_ms: stats(rounds.map((round) => round.c_minus_ctrl_p95_ms)),
  };
  const payload = { aggregate, rounds, rejected_rounds: rejected };
  await writeFile(path.join(resultsDir, 'summary.json'), `${JSON.stringify(payload, null, 2)}\n`);

  const number = (value) => value.toFixed(3);
  const spread = (entry) => entry ? `${number(entry.median)} [${number(entry.min)} to ${number(entry.max)}]` : '—';
  const markdown = [
    '# Benchmark summary', '',
    `Valid rounds: **${rounds.length}/${ids.length}**. Values are median [min to max].`, '',
    '| Mode | Unpaid block (%) | Total outbound (MB) | Unpaid outbound (MB) | Crawler outbound (MB) | p95 on labeled valid clients (ms) |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    ...modes.map((mode) => { const row = aggregate.by_mode[mode]; return `| ${mode} | ${spread(row.unpaid_block_rate_pct)} | ${spread(row.total_mb)} | ${spread(row.unpaid_mb)} | ${spread(row.crawler_mb)} | ${spread(row.valid_p95_ms)} |`; }), '',
    '| Comparison | Block gain (pp) | Total saved (MB) | Unpaid saved (MB) |',
    '| --- | ---: | ---: | ---: |',
    ...[['C vs A', aggregate.c_vs_a], ['C vs B', aggregate.c_vs_b]].map(([label, row]) => `| ${label} | ${spread(row.block_gain_pp)} | ${spread(row.total_saved_mb)} | ${spread(row.unpaid_saved_mb)} |`), '',
    `Paired C − C-control p95 (ms) **${spread(aggregate.c_minus_ctrl_p95_ms)}**.`, '',
    '| Round | Order | C p95 (ms) | Control p95 (ms) | Paired Δ p95 (ms) |',
    '| --- | --- | ---: | ---: | ---: |',
    ...rounds.map((round) => `| ${round.run_id} | ${round.mode_order.join(' → ')} | ${number(round.by_mode.C.valid_p95_ms)} | ${number(round.by_mode['C-control'].valid_p95_ms)} | ${number(round.c_minus_ctrl_p95_ms)} |`), '',
    ...rejected.map(({ run_id, reason }) => `- Rejected ${run_id}: ${reason}`),
    '[Full per-round and per-group results](summary.json)', '',
  ];
  await writeFile(path.join(resultsDir, 'SUMMARY.md'), markdown.join('\n'));
  console.log(`Summarized ${rounds.length}/${ids.length} valid rounds in ${resultsDir}`);
  return payload;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = await summarizeResults(path.resolve(process.argv[2] || process.env.RESULTS_DIR || 'results/latest'));
  if (result.rejected_rounds.length > 0) process.exitCode = 1;
}

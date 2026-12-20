import { execSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createPayments } from '../server/payments.mjs';
import {
  articleIds,
  blockedUserAgent,
  createSite,
  loopback,
  otherCrawlerUserAgent,
  precomputeDecisions,
} from '../server/site.mjs';

const ROUNDS = Number(process.env.ROUNDS || 5);
const CONCURRENCY = Number(process.env.CONCURRENCY || 8);
const WARMUP_COUNT = 40;
const BASE_SEED = 20261220;
const MODES = ['A', 'B', 'C', 'C-control'];
const RUNS_DIR = path.resolve('results/runs');

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithSeed(items, seed) {
  const arr = [...items];
  const rng = mulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function computeHeaderBytes(res) {
  let headerStr = `HTTP/${res.httpVersion} ${res.statusCode} ${res.statusMessage}\r\n`;
  for (let i = 0; i < res.rawHeaders.length; i += 2) {
    headerStr += `${res.rawHeaders[i]}: ${res.rawHeaders[i + 1]}\r\n`;
  }
  headerStr += '\r\n';
  return Buffer.byteLength(headerStr, 'latin1');
}

function sendHttpRequest(agent, originUrl, reqSpec, requestId) {
  return new Promise((resolve) => {
    const startNs = process.hrtime.bigint();
    const target = new URL(`/articles/${reqSpec.articleId}`, originUrl);
    const headers = {
      'User-Agent': reqSpec.userAgent,
      'X-Request-Id': requestId,
      'Accept-Encoding': 'identity',
    };
    if (reqSpec.authorization) {
      headers.Authorization = reqSpec.authorization;
    }

    const req = http.request(
      target,
      {
        method: 'GET',
        agent,
        headers,
      },
      (res) => {
        const headerBytes = computeHeaderBytes(res);
        let bodyBytes = 0;
        const chunks = [];
        res.on('data', (chunk) => {
          bodyBytes += chunk.length;
          chunks.push(chunk);
        });
        res.on('end', () => {
          const latencyMs = Number(process.hrtime.bigint() - startNs) / 1e6;
          const bodyText = Buffer.concat(chunks).toString('utf8');
          const contentId = res.headers['x-content-id'] || null;
          resolve({
            status: res.statusCode,
            content_received: res.statusCode === 200 && Boolean(contentId),
            content_id: contentId,
            header_bytes: headerBytes,
            body_bytes: bodyBytes,
            total_bytes: headerBytes + bodyBytes,
            latency_ms: Number(latencyMs.toFixed(3)),
            error: null,
            body_preview: bodyText.slice(0, 64),
          });
        });
      }
    );

    req.setTimeout(10000, () => {
      req.destroy(new Error('request_timeout'));
    });

    req.on('error', (err) => {
      const latencyMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      resolve({
        status: 0,
        content_received: false,
        content_id: null,
        header_bytes: 0,
        body_bytes: 0,
        total_bytes: 0,
        latency_ms: Number(latencyMs.toFixed(3)),
        error: err.message,
      });
    });

    req.end();
  });
}

async function verifyByteCounting() {
  const server = createSite({ mode: 'A', runId: 'byte-check' });
  await new Promise((resolve) => server.listen(0, loopback, resolve));
  const { port } = server.address();
  const origin = `http://${loopback}:${port}`;
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });

  try {
    // Send two requests on the same keep-alive socket and verify exact body_bytes
    const r1 = await sendHttpRequest(
      agent,
      origin,
      { articleId: articleIds[0], userAgent: 'ByteCheck/1.0' },
      'byte-check-1'
    );
    const r2 = await sendHttpRequest(
      agent,
      origin,
      { articleId: articleIds[0], userAgent: 'ByteCheck/1.0' },
      'byte-check-2'
    );
    if (r1.status !== 200 || r2.status !== 200 || r1.body_bytes !== r2.body_bytes || r1.total_bytes <= r1.body_bytes) {
      throw new Error(`Byte counting check failed: r1=${JSON.stringify(r1)}, r2=${JSON.stringify(r2)}`);
    }
    return { passed: true, body_bytes: r1.body_bytes, header_bytes: r1.header_bytes, total_bytes: r1.total_bytes };
  } finally {
    agent.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
}

function buildSchedule(payments, seed) {
  const items = [];
  const pushGroup = (count, group, userAgent, withToken) => {
    for (let i = 0; i < count; i++) {
      const articleId = articleIds[i % articleIds.length];
      const authorization = withToken ? `Bearer ${payments.issueAccessToken(articleId)}` : null;
      items.push({ group, articleId, userAgent, authorization });
    }
  };

  pushGroup(400, 'valid_user', 'Mozilla/5.0 SeminarUser/1.0', true);
  pushGroup(100, 'authorized_crawler', blockedUserAgent, true);
  pushGroup(300, 'unpaid_listed', blockedUserAgent, false);
  pushGroup(200, 'unpaid_unlisted', otherCrawlerUserAgent, false);

  return shuffleWithSeed(items, seed).map((item, idx) => ({
    ...item,
    requestId: `req-${String(idx + 1).padStart(4, '0')}`,
  }));
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) break;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}

async function runMode({ runId, mode, payments, schedule, quoteIssuedAt }) {
  const serverLogs = [];
  const precomputed =
    mode === 'C-control'
      ? precomputeDecisions(
          payments,
          schedule.map((s) => ({
            requestId: s.requestId,
            articleId: s.articleId,
            authorization: s.authorization,
          }))
        )
      : undefined;

  const server = createSite({
    mode,
    payments,
    precomputed,
    quoteIssuedAt,
    runId,
    writeAccessLog: (entry) => serverLogs.push(entry),
  });

  await new Promise((resolve) => server.listen(0, loopback, resolve));
  const { port } = server.address();
  const origin = `http://${loopback}:${port}`;
  const agent = new http.Agent({ keepAlive: true, maxSockets: CONCURRENCY });

  try {
    // Warm-up (excluded from measurement logs)
    const warmupItems = schedule.slice(0, WARMUP_COUNT);
    await runPool(warmupItems, CONCURRENCY, (item, idx) =>
      sendHttpRequest(agent, origin, item, `warmup-${idx + 1}`)
    );
    serverLogs.length = 0; // Discard warm-up server logs

    // Measured 1,000 requests
    const runnerLogs = await runPool(schedule, CONCURRENCY, async (item) => {
      const res = await sendHttpRequest(agent, origin, item, item.requestId);
      return {
        run_id: runId,
        mode,
        request_id: item.requestId,
        group: item.group,
        article_id: item.articleId,
        status: res.status,
        content_received: res.content_received,
        content_id: res.content_id,
        header_bytes: res.header_bytes,
        body_bytes: res.body_bytes,
        total_bytes: res.total_bytes,
        latency_ms: res.latency_ms,
        error: res.error,
      };
    });

    return { runnerLogs, serverLogs };
  } finally {
    agent.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
}

function getCommitHash() {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

async function main() {
  const byteCheck = await verifyByteCounting();
  console.log(`Byte-counting check passed: body=${byteCheck.body_bytes}B, total=${byteCheck.total_bytes}B`);

  await mkdir(RUNS_DIR, { recursive: true });
  const commit = getCommitHash();

  for (let r = 0; r < ROUNDS; r++) {
    const roundNum = r + 1;
    const runId = `round-${String(roundNum).padStart(2, '0')}`;
    const seed = BASE_SEED + r;
    const modeOrder = MODES.map((_, i) => MODES[(i + r) % MODES.length]);
    const payments = createPayments();
    const quoteIssuedAt = Date.now();
    const schedule = buildSchedule(payments, seed);

    const allRunnerLogs = [];
    const allServerLogs = [];

    for (const mode of modeOrder) {
      const { runnerLogs, serverLogs } = await runMode({
        runId,
        mode,
        payments,
        schedule,
        quoteIssuedAt,
      });
      allRunnerLogs.push(...runnerLogs);
      allServerLogs.push(...serverLogs);
    }

    const errors = allRunnerLogs.filter((l) => l.error !== null);
    const roundDir = path.join(RUNS_DIR, runId);
    await mkdir(roundDir, { recursive: true });

    const meta = {
      run_id: runId,
      seed,
      mode_order: modeOrder,
      warm_up: WARMUP_COUNT,
      measured_per_mode: schedule.length,
      concurrency: CONCURRENCY,
      keep_alive: true,
      cache: 'disabled',
      compression: 'identity (disabled)',
      runtime: process.version,
      os: `${os.platform()} ${os.release()}`,
      machine: `${os.cpus()[0]?.model || 'unknown'} (${os.cpus().length} cores)`,
      commit,
      runner_log_count: allRunnerLogs.length,
      server_log_count: allServerLogs.length,
      error_count: errors.length,
      valid_round: allRunnerLogs.length === 4000 && allServerLogs.length === 4000 && errors.length === 0,
    };

    await writeFile(path.join(roundDir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
    await writeFile(
      path.join(roundDir, 'runner.jsonl'),
      allRunnerLogs.map((e) => JSON.stringify(e)).join('\n') + '\n',
      'utf8'
    );
    await writeFile(
      path.join(roundDir, 'server-access.jsonl'),
      allServerLogs.map((e) => JSON.stringify(e)).join('\n') + '\n',
      'utf8'
    );

    console.log(
      `[${runId}] order=${modeOrder.join(',')} runner=${allRunnerLogs.length} server=${allServerLogs.length} errors=${errors.length} valid=${meta.valid_round}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import { execSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { summarizeResults } from './summarize-results.mjs';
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
const RESULTS_DIR = path.resolve(process.env.RESULTS_DIR || 'results/latest');
const RUNS_DIR = path.join(RESULTS_DIR, 'runs');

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

    let connection;
    let startBytes;
    const latencyMs = () => Number(process.hrtime.bigint() - startNs) / 1e6;
    const fail = (error) => resolve({
      status: 0, content_received: false, content_id: null, body_sha256: null,
      header_bytes: 0, body_bytes: 0, total_bytes: 0,
      latency_ms: latencyMs(), error: error.message,
    });

    const req = http.request(
      target,
      {
        method: 'GET',
        agent,
        headers,
      },
      (res) => {
        let bodyBytes = 0;
        const chunks = [];
        res.on('data', (chunk) => {
          bodyBytes += chunk.length;
          chunks.push(chunk);
        });
        res.on('error', fail);
        res.on('end', () => {
          const elapsed = latencyMs();
          const totalBytes = connection.bytesRead - startBytes;
          if (totalBytes <= bodyBytes || Number(res.headers['content-length']) !== bodyBytes) {
            return fail(new Error('wire_byte_count_mismatch'));
          }
          const body = Buffer.concat(chunks, bodyBytes);
          const contentId = res.headers['x-content-id'] || null;
          resolve({
            status: res.statusCode,
            content_received: res.statusCode === 200 && contentId === reqSpec.articleId && body[0] === 35,
            content_id: contentId,
            header_bytes: totalBytes - bodyBytes,
            body_bytes: bodyBytes,
            total_bytes: totalBytes,
            latency_ms: elapsed,
            error: null,
            body_sha256: createHash('sha256').update(body).digest('hex'),
            reused_socket: req.reusedSocket,
          });
        });
      }
    );

    req.once('socket', (socket) => {
      connection = socket;
      startBytes = socket.bytesRead;
    });
    req.setTimeout(10000, () => {
      req.destroy(new Error('request_timeout'));
    });

    req.on('error', fail);

    req.end();
  });
}

async function verifyByteCounting() {
  const body = Buffer.from('E2 byte fixture: tiếng Việt\n');
  const responses = ['200 OK', '402 Payment Required'].map((status) => Buffer.concat([
    Buffer.from(`HTTP/1.1 ${status}\r\nContent-Length: ${body.length}\r\nConnection: keep-alive\r\n\r\n`),
    body,
  ]));
  let connections = 0;
  const server = net.createServer((socket) => {
    connections++;
    let index = 0;
    let input = '';
    socket.setEncoding('latin1');
    socket.on('data', (chunk) => {
      input += chunk;
      const end = input.indexOf('\r\n\r\n');
      if (end < 0) return;
      input = input.slice(end + 4);
      socket.write(responses[index++]);
    });
  });
  server.listen(0, loopback);
  await once(server, 'listening');
  const { port } = server.address();
  const origin = `http://${loopback}:${port}`;
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });

  try {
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
    if (r1.status !== 200 || r2.status !== 402 || connections !== 1 || !r2.reused_socket ||
        r1.body_bytes !== body.length || r2.body_bytes !== body.length ||
        r1.total_bytes !== responses[0].length || r2.total_bytes !== responses[1].length) {
      throw new Error(`Byte counting check failed: r1=${JSON.stringify(r1)}, r2=${JSON.stringify(r2)}`);
    }
    return { passed: true, response_200_bytes: r1.total_bytes, response_402_bytes: r2.total_bytes, reused_socket: true };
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
      const authorization = withToken ? `Bearer ${payments.issueAccessToken(articleId)}` : '';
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
  const warmupItems = schedule.slice(0, WARMUP_COUNT).map((item, idx) => ({ ...item, requestId: `warmup-${idx + 1}` }));
  const precomputed =
    mode === 'C-control'
      ? precomputeDecisions(
          payments,
          [...warmupItems, ...schedule]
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

  server.listen(0, loopback);
  await once(server, 'listening');
  const { port } = server.address();
  const origin = `http://${loopback}:${port}`;
  const agent = new http.Agent({ keepAlive: true, maxSockets: CONCURRENCY });

  try {
    // Warm-up (excluded from measurement logs)
    const warmup = await runPool(warmupItems, CONCURRENCY, (item) =>
      sendHttpRequest(agent, origin, item, item.requestId)
    );
    if (warmup.some((row) => row.error || row.status >= 500)) throw new Error(`Warm-up failed in ${runId}/${mode}`);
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
        body_sha256: res.body_sha256,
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
  if (!Number.isSafeInteger(ROUNDS) || ROUNDS < 1 || !Number.isSafeInteger(CONCURRENCY) || CONCURRENCY < 1) {
    throw new Error('ROUNDS and CONCURRENCY must be positive integers');
  }
  const byteCheck = await verifyByteCounting();
  console.log(`Byte-counting check passed: ${byteCheck.response_200_bytes} B (200), ${byteCheck.response_402_bytes} B (402), one socket`);

  await mkdir(RUNS_DIR, { recursive: true });
  const roundIds = [];
  const batchId = randomUUID();
  const startedAt = new Date().toISOString();
  const commit = getCommitHash();

  for (let r = 0; r < ROUNDS; r++) {
    const roundNum = r + 1;
    const runId = `round-${String(roundNum).padStart(2, '0')}`;
    roundIds.push(runId);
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
      batch_id: batchId,
      run_id: runId,
      seed,
      mode_order: modeOrder,
      warm_up: WARMUP_COUNT,
      measured_per_mode: schedule.length,
      concurrency: CONCURRENCY,
      keep_alive: true,
      cache: 'disabled',
      compression: 'identity (disabled)',
      retry: false,
      http: 'HTTP/1.1 loopback',
      dispatch: 'fixed seeded queue, bounded concurrency, no rate limiter',
      runtime: process.version,
      os: `${os.platform()} ${os.release()}`,
      machine: `${os.cpus()[0]?.model || 'unknown'} (${os.cpus().length} logical CPUs)`,
      commit,
      runner_log_count: allRunnerLogs.length,
      server_log_count: allServerLogs.length,
      error_count: errors.length,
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
      `[${runId}] order=${modeOrder.join(',')} runner=${allRunnerLogs.length} server=${allServerLogs.length} errors=${errors.length}`
    );
  }
  await writeFile(path.join(RESULTS_DIR, 'manifest.json'), `${JSON.stringify({
    batch_id: batchId, started_at: startedAt, round_ids: roundIds, byte_check: byteCheck,
  }, null, 2)}\n`);
  const result = await summarizeResults(RESULTS_DIR);
  if (result.rejected_rounds.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

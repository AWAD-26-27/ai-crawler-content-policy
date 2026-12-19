import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { createPayments } from '../server/payments.mjs';
import {
  articleIds, blockedUserAgent, createSite, loopback, otherCrawlerUserAgent, precomputeDecisions,
} from '../server/site.mjs';

const log = [];
const servers = [];
const samples = {};
const policyMatrix = {};
const runId = 'server-handoff';
const [articleId, secondArticleId, disallowedId] = articleIds;
const articleUrl = `/articles/${articleId}`;
const otherArticleUrl = `/articles/${secondArticleId}`;
const title = 'AI Agent Observability and Evaluation';
const quoteIssuedAt = Date.parse('2026-12-20T00:00:00Z');
let now = quoteIssuedAt;
const payments = createPayments({ now: () => now });
const valid = `Bearer ${payments.issueAccessToken(articleId)}`;
const rows = [
  { requestId: 'reader', agent: 'DemoBrowser/1.0', authorization: valid, A: 200, B: 200, C: 200 },
  { requestId: 'paid-crawler', agent: blockedUserAgent, authorization: valid, A: 200, B: 403, C: 200 },
  { requestId: 'unpaid-listed', agent: blockedUserAgent, A: 200, B: 403, C: 402 },
  { requestId: 'unpaid-unlisted', agent: otherCrawlerUserAgent, A: 200, B: 200, C: 402 },
];
const precomputed = precomputeDecisions(payments, rows.map((row) => ({ ...row, articleId })));

async function open(mode) {
  const server = createSite({ mode, runId, payments, quoteIssuedAt, precomputed, writeAccessLog: (entry) => log.push(entry) });
  server.listen(0, loopback);
  await once(server, 'listening');
  servers.push(server);
  const base = `http://${loopback}:${server.address().port}`;

  return async (requestId, path, { headers, ...init } = {}) => {
    const response = await fetch(`${base}${path}`, {
      redirect: 'manual',
      ...init,
      headers: { ...headers, 'X-Request-Id': requestId },
    });
    const body = await response.text();
    assert.equal(response.headers.get('x-request-id'), requestId);
    assert.equal(Number(response.headers.get('content-length')), Buffer.byteLength(body));
    return { status: response.status, headers: response.headers, body };
  };
}

function requestJson(body) {
  return { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } };
}

function removeCredentials(body) {
  const copy = { ...body };
  for (const field of ['quote_id', 'access_token', 'receipt_id']) {
    if (Object.hasOwn(copy, field)) copy[field] = '<redacted>';
  }
  return copy;
}

try {
  const site = {};
  const guidance = {};
  const cResponses = new Map();
  let referenceArticle;
  for (const mode of ['A', 'B', 'C', 'C-control']) {
    const get = site[mode] = await open(mode);
    policyMatrix[mode] = {};
    const home = await get('home', '/');
    assert.equal(home.status, 200);
    for (const id of articleIds) assert.match(home.body, new RegExp(`href="/articles/${id}"`));

    for (const [id, path] of [['robots', '/robots.txt'], ['llms', '/llms.txt'], ['guide', '/docs/crawl-guide.md']]) {
      const result = await get(id, path);
      assert.equal(result.status, 200);
      if (mode === 'A') guidance[id] = result.body;
      else assert.equal(result.body, guidance[id], `${path} must stay identical in ${mode}`);
    }

    for (const row of rows) {
      const result = await get(row.requestId, articleUrl, {
        headers: { 'User-Agent': row.agent, ...(row.authorization && { Authorization: row.authorization }) },
      });
      policyMatrix[mode][row.requestId] = result.status;
      assert.equal(result.status, row[mode === 'C-control' ? 'C' : mode], `${mode} / ${row.requestId}`);
      assert.equal(result.body.includes(title), result.status === 200);
      assert.equal(result.headers.get('x-content-id'), result.status === 200 ? articleId : null);
      if (result.status === 200) {
        referenceArticle ??= result.body;
        assert.equal(result.body, referenceArticle);
      }
      if (mode === 'C') cResponses.set(row.requestId, result);
      if (mode === 'C-control') assert.equal(result.body, cResponses.get(row.requestId).body);
    }
  }

  assert.match(guidance.robots, new RegExp(`Disallow: /articles/${disallowedId}\\$`));
  assert.match(guidance.llms, /\]\(\/docs\/crawl-guide\.md\)/);
  assert.equal((await site.A('disallowed-but-received', `/articles/${disallowedId}`)).status, 200);
  assert.equal((await site.A('direct-file', `/content/${articleId}.md`)).status, 404);
  assert.equal((await site.B('similar-user-agent', articleUrl, { headers: { 'User-Agent': 'NotSeminarCrawler/1.0' } })).status, 200);
  const deniedByUserAgent = await site.B('b-response-sample', articleUrl, { headers: { 'User-Agent': blockedUserAgent } });
  assert.equal(deniedByUserAgent.status, 403);

  const get = site.C;
  const quoteResponse = await get('quote', articleUrl);
  assert.equal(quoteResponse.status, 402);
  const quote = JSON.parse(quoteResponse.body);
  assert.equal(quote.article_url, articleUrl);
  assert.equal(quote.simulated, true);
  assert.equal(quote.amount, 1);
  assert.equal(quote.currency, 'demo-credit');
  assert.equal(quote.payment_url, '/payments/simulate');

  const confirmation = await get('simulated-payment', quote.payment_url, requestJson({ quote_id: quote.quote_id }));
  assert.equal(confirmation.status, 200);
  const receipt = JSON.parse(confirmation.body);
  assert.equal(receipt.article_url, articleUrl);
  assert.equal(receipt.amount, quote.amount);
  const repeated = await get('repeated-payment', quote.payment_url, requestJson({ quote_id: quote.quote_id }));
  assert.equal(repeated.body, confirmation.body);

  const paidResponse = await get('authorized-article', articleUrl, { headers: { Authorization: `Bearer ${receipt.access_token}` } });
  assert.equal(paidResponse.status, 200);
  assert.match(paidResponse.body, /^# AI Agent Observability and Evaluation/);
  assert.equal((await get('wrong-article', otherArticleUrl, { headers: { Authorization: valid } })).status, 402);
  const changedSignature = `${valid.slice(0, -2)}${valid.at(-2) === 'a' ? 'b' : 'a'}${valid.at(-1)}`;
  assert.equal((await get('changed-token', articleUrl, { headers: { Authorization: changedSignature } })).status, 402);
  assert.equal((await get('expired-token', articleUrl, {
    headers: { Authorization: `Bearer ${payments.issueAccessToken(articleId, now - 1)}` },
  })).status, 402);
  assert.equal((await get('quote-as-token', articleUrl, { headers: { Authorization: `Bearer ${quote.quote_id}` } })).status, 402);
  assert.equal((await get('bad-quote', quote.payment_url, requestJson({ quote_id: 'invalid' }))).status, 400);
  assert.equal((await get('bad-json', quote.payment_url, { ...requestJson({}), body: '{' })).status, 400);
  assert.equal((await get('unsupported-payment-body', quote.payment_url, { method: 'POST', body: 'payment' })).status, 415);
  assert.equal((await get('oversized-payment-body', quote.payment_url, requestJson({ quote_id: 'x'.repeat(8200) }))).status, 413);
  assert.equal((await site['C-control']('unknown-request', articleUrl, { headers: { Authorization: valid } })).status, 500);

  const browser = { Accept: 'text/html' };
  const browserQuote = await get('browser-quote', articleUrl, { headers: browser });
  assert.equal(browserQuote.status, 402);
  assert(!browserQuote.body.includes('<article'));
  const [, formQuote] = /name="quote_id" value="([^"]+)"/.exec(browserQuote.body);
  const browserPayment = await get('browser-payment', quote.payment_url, {
    method: 'POST', body: new URLSearchParams({ quote_id: formQuote }), headers: browser,
  });
  assert.equal(browserPayment.status, 303);
  assert.equal(browserPayment.headers.get('location'), articleUrl);
  const cookie = browserPayment.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly; SameSite=Strict/);
  const browserArticle = await get('browser-article', articleUrl, {
    headers: { ...browser, Cookie: cookie.split(';', 1)[0] },
  });
  assert.equal(browserArticle.status, 200);
  assert.match(browserArticle.body, new RegExp(`<h1>${title}</h1>`));

  now += 5 * 60 * 1000;
  assert.equal((await get('expired-quote', quote.payment_url, requestJson({ quote_id: quote.quote_id }))).status, 410);

  samples.robots_txt = guidance.robots;
  samples.llms_txt = guidance.llms;
  samples.policy_matrix = policyMatrix;
  samples.responses = [
    { mode: 'A', request_id: 'disallowed-but-received', status: 200, article_id: disallowedId },
    { mode: 'B', request_id: 'b-response-sample', status: 403, body: JSON.parse(deniedByUserAgent.body) },
    { mode: 'C', request_id: 'quote', status: 402, body: removeCredentials(quote) },
    { mode: 'C', request_id: 'simulated-payment', status: 200, body: removeCredentials(receipt) },
    { mode: 'C', request_id: 'authorized-article', status: 200, content_type: paidResponse.headers.get('content-type'),
      article_id: articleId, title, body_bytes: Buffer.byteLength(paidResponse.body) },
    { mode: 'C', request_id: 'browser-payment', status: 303, location: articleUrl },
    { mode: 'C', request_id: 'browser-article', status: 200, content_type: browserArticle.headers.get('content-type'),
      article_id: articleId, title, body_bytes: Buffer.byteLength(browserArticle.body) },
  ];
} finally {
  await Promise.all(servers.map((server) => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  })));
}

const byRequest = new Map();
for (const entry of log) {
  assert.equal(entry.run_id, runId);
  assert.equal(entry.completed, true);
  const key = `${entry.mode}/${entry.request_id}`;
  assert(!byRequest.has(key), `Duplicate access log entry ${key}`);
  byRequest.set(key, entry);
}
for (const sample of samples.responses) {
  const entry = byRequest.get(`${sample.mode}/${sample.request_id}`);
  assert.equal(entry.status, sample.status);
  if (sample.article_id) assert.equal(entry.article_id, sample.article_id);
}
assert.equal(byRequest.get('C/quote').decision, 'payment_required');
assert.equal(byRequest.get('B/b-response-sample').decision, 'blocked_user_agent');
assert.equal(byRequest.get('C/simulated-payment').decision, 'payment_simulated');
assert.equal(byRequest.get('C/authorized-article').decision, 'article_served');
assert(!JSON.stringify(log).includes(valid));

const output = new URL('../results/server-handoff/', import.meta.url);
await mkdir(output, { recursive: true });
await writeFile(new URL('access.jsonl', output), `${log.map((entry) => JSON.stringify(entry)).join('\n')}\n`);
await writeFile(new URL('http-samples.json', output), `${JSON.stringify(samples, null, 2)}\n`);
console.log(`Server handoff passed. Saved ${log.length} access entries and response samples to results/server-handoff/.`);

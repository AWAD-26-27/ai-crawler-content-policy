import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createPayments } from '../server/payments.mjs';
import { articleIds, createSite, loopback } from '../server/site.mjs';

const DEMO_DIR = path.resolve('results/demos');

async function main() {
  const accessLogs = [];
  const runId = 'demo-payment';
  const payments = createPayments();
  const server = createSite({
    mode: 'C',
    payments,
    runId,
    writeAccessLog: (entry) => accessLogs.push(entry),
  });

  server.listen(0, loopback);
  await once(server, 'listening');
  const { port } = server.address();
  const origin = `http://${loopback}:${port}`;
  const articlePath = `/articles/${articleIds[0]}`;
  const send = (urlPath, init) => fetch(`${origin}${urlPath}`, {
    ...init, redirect: 'error', signal: AbortSignal.timeout(5000),
  });

  try {
    // Flow 1: GET 402 -> POST /payments/simulate -> GET 200 with token
    const quoteRes = await send(articlePath, {
      headers: { 'X-Request-Id': 'pay-demo-quote' },
    });
    const quoteJson = await quoteRes.json();
    assert.equal(quoteRes.status, 402);
    assert.equal(quoteJson.payment_url, '/payments/simulate');
    assert.equal(quoteJson.article_url, articlePath);

    const payRes = await send(quoteJson.payment_url, {
      method: 'POST',
      headers: {
        'X-Request-Id': 'pay-demo-post',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ quote_id: quoteJson.quote_id }),
    });
    const payJson = await payRes.json();
    const rawToken = payJson.access_token;
    assert.equal(payRes.status, 200);
    assert(rawToken && payJson.article_url === articlePath);

    const articleRes = await send(articlePath, {
      headers: {
        'X-Request-Id': 'pay-demo-article',
        Authorization: `Bearer ${rawToken}`,
      },
    });
    const articleBody = await articleRes.text();
    const contentId = articleRes.headers.get('x-content-id');
    assert.equal(articleRes.status, 200);
    assert.equal(contentId, articleIds[0]);
    assert(articleBody.startsWith('# '));

    // Flow 2: Quote rejection case (stops before POST)
    const rejectQuoteRes = await send(articlePath, {
      headers: { 'X-Request-Id': 'pay-demo-reject-quote' },
    });
    const rejectQuoteJson = await rejectQuoteRes.json();
    const maxBudget = 0; // Simulate policy rejecting any non-zero quote
    const quoteAccepted = rejectQuoteJson.amount <= maxBudget;
    assert.equal(rejectQuoteRes.status, 402);
    assert.equal(quoteAccepted, false);
    assert.equal(accessLogs.filter((entry) => entry.method === 'POST').length, 1);

    const trace = {
      run_id: runId,
      article_url: articlePath,
      success_flow: {
        step_1_quote: {
          method: 'GET',
          url: articlePath,
          status: quoteRes.status,
          quote_id: '<redacted>',
          amount: quoteJson.amount,
          currency: quoteJson.currency,
          payment_url: quoteJson.payment_url,
        },
        step_2_payment: {
          method: 'POST',
          url: quoteJson.payment_url,
          status: payRes.status,
          access_token: '<redacted>',
        },
        step_3_fetch_with_token: {
          method: 'GET',
          url: articlePath,
          authorization: 'Bearer <redacted>',
          status: articleRes.status,
          content_received: Boolean(contentId),
          x_content_id: contentId,
          first_line: articleBody.split(/\r?\n/)[0],
          bytes: Buffer.byteLength(articleBody, 'utf8'),
        },
      },
      rejection_flow: {
        step_1_quote: {
          method: 'GET',
          url: articlePath,
          status: rejectQuoteRes.status,
          quote_id: '<redacted>',
          amount: rejectQuoteJson.amount,
          currency: rejectQuoteJson.currency,
        },
        decision: quoteAccepted ? 'accepted' : 'rejected_before_post',
        post_sent: false,
      },
    };

    await mkdir(DEMO_DIR, { recursive: true });
    await writeFile(
      path.join(DEMO_DIR, 'payment-demo.json'),
      JSON.stringify(trace, null, 2) + '\n',
      'utf8'
    );
    await writeFile(
      path.join(DEMO_DIR, 'payment-access.jsonl'),
      accessLogs.map((e) => JSON.stringify(e)).join('\n') + '\n',
      'utf8'
    );

    console.log(
      `Payment demo passed: flow=${quoteRes.status}->${payRes.status}->${articleRes.status}, content_id=${contentId}, rejection_stopped_before_post=true`
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

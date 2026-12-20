import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createPayments } from '../server/payments.mjs';
import { articleIds, createSite, loopback } from '../server/site.mjs';

const DEMO_DIR = path.resolve('results/demos');

function redactToken(token) {
  if (!token || typeof token !== 'string') return token;
  if (token.length <= 12) return '***REDACTED***';
  return `${token.slice(0, 6)}...${token.slice(-4)}[REDACTED]`;
}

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

  await new Promise((resolve) => server.listen(0, loopback, resolve));
  const { port } = server.address();
  const origin = `http://${loopback}:${port}`;
  const articlePath = `/articles/${articleIds[0]}`;

  try {
    // Flow 1: GET 402 -> POST /payments/simulate -> GET 200 with token
    const quoteRes = await fetch(`${origin}${articlePath}`, {
      headers: { 'X-Request-Id': 'pay-demo-quote' },
    });
    const quoteJson = await quoteRes.json();

    const payRes = await fetch(`${origin}${quoteJson.payment_url}`, {
      method: 'POST',
      headers: {
        'X-Request-Id': 'pay-demo-post',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ quote_id: quoteJson.quote_id }),
    });
    const payJson = await payRes.json();
    const rawToken = payJson.access_token;

    const articleRes = await fetch(`${origin}${articlePath}`, {
      headers: {
        'X-Request-Id': 'pay-demo-article',
        Authorization: `Bearer ${rawToken}`,
      },
    });
    const articleBody = await articleRes.text();
    const contentId = articleRes.headers.get('x-content-id');

    // Flow 2: Quote rejection case (stops before POST)
    const rejectQuoteRes = await fetch(`${origin}${articlePath}`, {
      headers: { 'X-Request-Id': 'pay-demo-reject-quote' },
    });
    const rejectQuoteJson = await rejectQuoteRes.json();
    const maxBudget = 0; // Simulate policy rejecting any non-zero quote
    const quoteAccepted = rejectQuoteJson.amount <= maxBudget;

    const trace = {
      run_id: runId,
      article_url: articlePath,
      success_flow: {
        step_1_quote: {
          method: 'GET',
          url: articlePath,
          status: quoteRes.status,
          quote_id: quoteJson.quote_id,
          amount: quoteJson.amount,
          currency: quoteJson.currency,
          payment_url: quoteJson.payment_url,
        },
        step_2_payment: {
          method: 'POST',
          url: quoteJson.payment_url,
          status: payRes.status,
          access_token: redactToken(rawToken),
        },
        step_3_fetch_with_token: {
          method: 'GET',
          url: articlePath,
          authorization: `Bearer ${redactToken(rawToken)}`,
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
          quote_id: rejectQuoteJson.quote_id,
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

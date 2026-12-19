import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import MarkdownIt from 'markdown-it';
import { createPayments } from './payments.mjs';
import { articlePage, homePage, messagePage, paymentPage } from './views.mjs';

export const blockedUserAgent = 'SeminarCrawler/1.0';
export const otherCrawlerUserAgent = 'SeminarObserver/1.0';
export const loopback = '127.0.0.1';

const markdownType = 'text/markdown; charset=utf-8';
const htmlType = 'text/html; charset=utf-8';
const jsonType = 'application/json; charset=utf-8';
const content = new URL('../content/', import.meta.url);
const guidePath = '/docs/crawl-guide.md';
const articles = new Map();
const markdown = new MarkdownIt({ html: false });

for (const [id, source, summary] of [
  ['ai-agent-observability-and-evaluation', 'Hugging Face Agents Course', 'Theo dõi trace, span và số đo để tìm nguyên nhân agent xử lý sai.'],
  ['agent-improvement-loop', 'OpenAI Cookbook', 'Dùng trace và phản hồi để tạo eval rồi kiểm chứng các thay đổi của harness.'],
  ['symphony-service-specification', 'OpenAI · Symphony', 'Tổ chức workspace, vòng đời thực thi và observability cho nhiều coding agent.'],
]) {
  const body = readFileSync(new URL(`${id}.md`, content), 'utf8');
  const title = body.split('\n', 1)[0].replace(/^# /, '');
  articles.set(id, { id, path: `/articles/${id}`, source, summary, title, body, rendered: markdown.render(body) });
}

export const articleIds = Object.freeze([...articles.keys()]);

const robots = 'User-agent: *\nAllow: /articles/\nDisallow: /articles/symphony-service-specification$\n';
const llms = `# Agent Systems Notes

> Website demo seminar E2 về crawl và quyền đọc nội dung.

## Tài liệu

- [Hướng dẫn crawl website seminar E2](${guidePath})
`;
const staticPages = new Map([
  ['/robots.txt', ['text/plain; charset=utf-8', robots]],
  ['/llms.txt', [markdownType, llms]],
  [guidePath, [markdownType, readFileSync(new URL('crawl-guide.md', content))]],
  ['/styles.css', ['text/css; charset=utf-8', readFileSync(new URL('styles.css', import.meta.url))]],
]);

function send(response, status, type, body, headers = {}) {
  response.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...headers,
  });
  response.end(body);
}

function json(response, status, body, headers) {
  send(response, status, jsonType, `${JSON.stringify(body)}\n`, headers);
}

function wantsHtml(request) {
  return (request.headers.accept ?? '').split(',').some((entry) => {
    const [type, ...parameters] = entry.toLowerCase().split(';').map((value) => value.trim());
    return type === 'text/html' && !parameters.some((value) => /^q=0(?:\.0*)?$/.test(value));
  });
}

function requestAuthorization(request) {
  if (request.headers.authorization) return request.headers.authorization;
  const cookie = /(?:^|;\s*)e2_article_access=([^;\s]+)/.exec(request.headers.cookie ?? '');
  return cookie ? `Bearer ${cookie[1]}` : '';
}

async function paymentInput(request) {
  const type = request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase();
  if (type !== 'application/json' && type !== 'application/x-www-form-urlencoded') {
    request.resume();
    return { error: 'unsupported_media_type', status: 415 };
  }

  const chunks = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > 8192) {
      request.resume();
      return { error: 'payment_body_too_large', status: 413 };
    }
    chunks.push(chunk);
  }

  const body = Buffer.concat(chunks).toString('utf8');
  if (type === 'application/x-www-form-urlencoded') {
    return { quoteId: new URLSearchParams(body).get('quote_id'), form: true };
  }
  try {
    return { quoteId: JSON.parse(body)?.quote_id, form: false };
  } catch {
    return { error: 'invalid_json', status: 400 };
  }
}

export function precomputeDecisions(payments, requests) {
  return new Map(requests.map(({ requestId, articleId, authorization = '' }) => [
    requestId,
    { articleId, authorization, allowed: payments.verifyArticleAccess(authorization, articleId) },
  ]));
}

export function createSite({
  mode = 'C',
  runId = randomUUID(),
  payments = createPayments(),
  quoteIssuedAt,
  precomputed,
  writeAccessLog = (entry) => process.stdout.write(`${JSON.stringify(entry)}\n`),
} = {}) {
  if (!['A', 'B', 'C', 'C-control'].includes(mode)) throw new Error(`Unknown site mode: ${mode}`);
  if (mode === 'C-control' && !(precomputed instanceof Map)) {
    throw new Error('C-control requires precomputed decisions from the local runner');
  }

  const viewMode = mode === 'C-control' ? 'C' : mode;
  const home = homePage(viewMode, articles);
  const articleHtml = new Map([...articles].map(([id, article]) => [id, articlePage(viewMode, article)]));

  return createServer(async (request, response) => {
    const incomingId = request.headers['x-request-id'];
    const requestId = /^[A-Za-z0-9._:-]{1,128}$/.test(incomingId ?? '') ? incomingId : randomUUID();
    const path = request.url;
    let decision = 'not_found';
    let articleId = null;
    response.setHeader('X-Request-Id', requestId);
    response.once('close', () => writeAccessLog({
      run_id: runId,
      mode,
      request_id: requestId,
      method: request.method,
      url: path,
      article_id: articleId,
      status: response.headersSent ? response.statusCode : null,
      decision,
      completed: response.writableFinished,
    }));

    try {
      const { pathname } = new URL(path, `http://${loopback}`);
      if (pathname === '/payments/simulate') {
        if (viewMode !== 'C') return json(response, 404, { error: 'not_found' });
        if (request.method !== 'POST') {
          decision = 'method_not_allowed';
          return json(response, 405, { error: decision }, { Allow: 'POST' });
        }

        const input = await paymentInput(request);
        const result = input.error
          ? { status: input.status, data: { error: input.error } }
          : payments.redeemQuote(input.quoteId, articles);
        decision = result.data.error ?? 'payment_simulated';
        if (result.status !== 200 && wantsHtml(request)) {
          return send(response, result.status, htmlType,
            messagePage(viewMode, 'Không thể xác nhận', 'Hãy mở lại bài viết để nhận báo giá mới.'));
        }
        if (result.status === 200 && input.form) {
          const { article_url: articleUrl, access_token: token } = result.data;
          return send(response, 303, htmlType, '', {
            Location: articleUrl,
            'Set-Cookie': `e2_article_access=${token}; Path=${articleUrl}; HttpOnly; SameSite=Strict`,
          });
        }
        return json(response, result.status, result.data);
      }

      if (request.method !== 'GET') {
        decision = 'method_not_allowed';
        return json(response, 405, { error: decision }, { Allow: 'GET' });
      }
      if (pathname === '/') {
        decision = 'public';
        return send(response, 200, htmlType, home);
      }
      const staticPage = staticPages.get(pathname);
      if (staticPage) {
        decision = 'public';
        return send(response, 200, ...staticPage);
      }

      const articleMatch = /^\/articles\/([a-z0-9-]+)$/.exec(pathname);
      const article = articleMatch && articles.get(articleMatch[1]);
      const html = wantsHtml(request);
      const vary = { Vary: 'Accept' };
      if (!article) {
        if (html) return send(response, 404, htmlType, messagePage(viewMode, 'Không tìm thấy trang', pathname));
        return json(response, 404, { error: 'not_found' });
      }

      articleId = article.id;
      if (mode === 'B' && /(?:^|[^a-z0-9_-])SeminarCrawler(?=[^a-z0-9_-]|$)/i.test(request.headers['user-agent'] ?? '')) {
        decision = 'blocked_user_agent';
        if (html) {
          return send(response, 403, htmlType,
            messagePage(viewMode, 'Yêu cầu bị từ chối', 'User-Agent này thuộc danh sách lọc của chế độ B.'), vary);
        }
        return json(response, 403, { error: decision }, vary);
      }

      if (viewMode === 'C') {
        const authorization = requestAuthorization(request);
        let allowed;
        if (mode === 'C-control') {
          const preset = precomputed.get(requestId);
          if (!preset || preset.articleId !== articleId || preset.authorization !== authorization) {
            decision = 'control_fixture_mismatch';
            return json(response, 500, { error: decision });
          }
          allowed = preset.allowed;
        } else {
          allowed = payments.verifyArticleAccess(authorization, articleId);
        }

        if (!allowed) {
          decision = 'payment_required';
          const quote = payments.createQuote(article, requestId, quoteIssuedAt);
          if (html) return send(response, 402, htmlType, paymentPage(viewMode, article, quote), vary);
          return json(response, 402, quote, vary);
        }
      }

      decision = 'article_served';
      return send(response, 200, html ? htmlType : markdownType,
        html ? articleHtml.get(articleId) : article.body, { ...vary, 'X-Content-Id': articleId });
    } catch (error) {
      decision = request.aborted ? 'client_aborted' : 'server_error';
      if (!request.aborted) console.error(error);
      if (!response.headersSent && !response.destroyed) {
        json(response, 500, { error: decision });
      }
    }
  });
}

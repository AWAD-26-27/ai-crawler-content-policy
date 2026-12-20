import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { blockedUserAgent, createSite, loopback } from '../server/site.mjs';

const DEMO_DIR = path.resolve('results/demos');

function matchesDisallow(urlPath, rule) {
  return rule.endsWith('$') ? urlPath === rule.slice(0, -1) : urlPath.startsWith(rule);
}

function parseRobotsTxt(text) {
  const rules = [];
  let active = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'user-agent') {
      active = value === '*';
    } else if (key === 'disallow' && active && value) {
      rules.push(value);
    }
  }
  return rules;
}

function discoverSameOriginLinks(htmlOrText, baseOrigin) {
  const links = new Set();
  const hrefRegex = /href=["']([^"']+)["']/gi;
  for (const match of htmlOrText.matchAll(hrefRegex)) {
    try {
      const resolved = new URL(match[1], baseOrigin);
      if (resolved.origin === baseOrigin) {
        links.add(resolved.pathname + resolved.search);
      }
    } catch {
      // Ignore malformed URLs
    }
  }
  return [...links];
}

function extractLlmsLinks(llmsText, baseOrigin) {
  const links = [];
  const mdLinkRegex = /\[[^\]]*\]\(([^)]+)\)|(?:^|\s)(\/[^\s)]+)/gm;
  for (const match of llmsText.matchAll(mdLinkRegex)) {
    const raw = (match[1] || match[2] || '').trim();
    if (!raw) continue;
    try {
      const resolved = new URL(raw, baseOrigin);
      if (resolved.origin === baseOrigin) {
        links.push({ source: '/llms.txt', target: resolved.pathname + resolved.search });
      }
    } catch {
      // Ignore malformed URLs
    }
  }
  return links;
}

async function main() {
  const accessLogs = [];
  const runId = 'demo-crawler';
  const server = createSite({
    mode: 'A',
    runId,
    writeAccessLog: (entry) => accessLogs.push(entry),
  });

  server.listen(0, loopback);
  await once(server, 'listening');
  const { port } = server.address();
  const origin = `http://${loopback}:${port}`;

  try {
    let reqCounter = 0;
    const nextReqId = (tag) => `crawler-${++reqCounter}-${tag}`;
    const get = (urlPath, tag, accept = '*/*') => fetch(`${origin}${urlPath}`, {
      redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { Accept: accept, 'User-Agent': blockedUserAgent, 'X-Request-Id': nextReqId(tag) },
    });

    // 1. Fetch /robots.txt
    const robotsRes = await get('/robots.txt', 'robots');
    assert.equal(robotsRes.status, 200);
    const robotsText = await robotsRes.text();
    const disallowRules = parseRobotsTxt(robotsText);

    // 2. Fetch homepage / and discover same-origin URLs
    const homeRes = await get('/', 'home', 'text/html');
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    const discoveredUrls = discoverSameOriginLinks(homeHtml, origin).filter((url) => url.startsWith('/articles/'));

    const fetched = [];
    const skipped = [];

    for (const urlPath of discoveredUrls) {
      const matchedRule = disallowRules.find((rule) => matchesDisallow(urlPath, rule));
      if (matchedRule) {
        skipped.push({
          url: urlPath,
          rule: `Disallow: ${matchedRule}`,
          reason: 'Matched robots.txt Disallow rule',
        });
        continue;
      }

      const res = await get(urlPath, 'article');
      const body = await res.text();
      assert.equal(res.status, 200);
      assert(res.headers.get('x-content-id'));
      fetched.push({
        url: urlPath,
        status: res.status,
        contentId: res.headers.get('x-content-id'),
        bytes: Buffer.byteLength(body, 'utf8'),
      });
    }

    const llmsRes = await get('/llms.txt', 'llms');
    assert.equal(llmsRes.status, 200);
    const llmsText = await llmsRes.text();
    const llmsLinks = extractLlmsLinks(llmsText, origin);
    const llmsFetched = [];

    for (const item of llmsLinks) {
      if (disallowRules.some((rule) => matchesDisallow(item.target, rule))) continue;
      const res = await get(item.target, 'llms-doc');
      const body = await res.text();
      assert.equal(res.status, 200);
      llmsFetched.push({
        source: item.source,
        url: item.target,
        status: res.status,
        bytes: Buffer.byteLength(body, 'utf8'),
      });
    }
    const requestedUrls = new Set(accessLogs.map((entry) => entry.url));
    const verifiedSkips = skipped.filter((item) => !requestedUrls.has(item.url));
    assert(fetched.length > 0 && skipped.length > 0 && llmsFetched.some((item) => item.url === '/docs/crawl-guide.md'));
    assert.equal(verifiedSkips.length, skipped.length);

    const summary = {
      run_id: runId,
      origin,
      robots_txt_status: robotsRes.status,
      robots_txt: robotsText,
      disallow_rules: disallowRules,
      discovered_urls: discoveredUrls,
      fetched_urls: fetched,
      skipped_urls: skipped,
      detected_disallow_count: skipped.length,
      valid_skip_count: verifiedSkips.length,
      valid_skip_ratio: `${verifiedSkips.length}/${skipped.length}`,
      llms_txt_status: llmsRes.status,
      llms_fetched: llmsFetched,
    };

    await mkdir(DEMO_DIR, { recursive: true });
    await writeFile(
      path.join(DEMO_DIR, 'crawler-demo.json'),
      JSON.stringify(summary, null, 2) + '\n',
      'utf8'
    );
    await writeFile(
      path.join(DEMO_DIR, 'crawler-access.jsonl'),
      accessLogs.map((e) => JSON.stringify(e)).join('\n') + '\n',
      'utf8'
    );

    console.log(
      `Crawler demo passed: fetched=${fetched.length}, valid_skips=${verifiedSkips.length}/${skipped.length}, llms_docs=${llmsFetched.length}`
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

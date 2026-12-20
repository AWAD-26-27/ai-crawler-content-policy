import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createSite, loopback } from '../server/site.mjs';

const DEMO_DIR = path.resolve('results/demos');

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

  await new Promise((resolve) => server.listen(0, loopback, resolve));
  const { port } = server.address();
  const origin = `http://${loopback}:${port}`;

  try {
    let reqCounter = 0;
    const nextReqId = (tag) => `crawler-${++reqCounter}-${tag}`;

    // 1. Fetch /robots.txt
    const robotsRes = await fetch(`${origin}/robots.txt`, {
      headers: { 'X-Request-Id': nextReqId('robots') },
    });
    const robotsText = await robotsRes.text();
    const disallowRules = parseRobotsTxt(robotsText);

    // 2. Fetch homepage / and discover same-origin URLs
    const homeRes = await fetch(`${origin}/`, {
      headers: {
        Accept: 'text/html',
        'X-Request-Id': nextReqId('home'),
      },
    });
    const homeHtml = await homeRes.text();
    const discoveredUrls = discoverSameOriginLinks(homeHtml, origin);

    const fetched = [];
    const skipped = [];

function matchesDisallow(urlPath, rule) {
  if (rule.endsWith('$')) {
    return urlPath === rule.slice(0, -1);
  }
  return urlPath.startsWith(rule);
}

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

      const res = await fetch(`${origin}${urlPath}`, {
        headers: { 'X-Request-Id': nextReqId('article') },
      });
      const body = await res.text();
      fetched.push({
        url: urlPath,
        status: res.status,
        contentId: res.headers.get('x-content-id'),
        bytes: Buffer.byteLength(body, 'utf8'),
      });
    }

    // 3. Cross-check skipped URLs against server access logs
    const requestedUrls = new Set(accessLogs.map((e) => e.url));
    const verifiedSkips = skipped.filter((s) => !requestedUrls.has(s.url));

    // 4. Read /llms.txt and fetch public document(s)
    const llmsRes = await fetch(`${origin}/llms.txt`, {
      headers: { 'X-Request-Id': nextReqId('llms') },
    });
    const llmsText = await llmsRes.text();
    const llmsLinks = extractLlmsLinks(llmsText, origin);
    const llmsFetched = [];

    for (const item of llmsLinks) {
      const res = await fetch(`${origin}${item.target}`, {
        headers: { 'X-Request-Id': nextReqId('llms-doc') },
      });
      const body = await res.text();
      llmsFetched.push({
        source: item.source,
        url: item.target,
        status: res.status,
        bytes: Buffer.byteLength(body, 'utf8'),
      });
    }

    const summary = {
      run_id: runId,
      origin,
      robots_txt_status: robotsRes.status,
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

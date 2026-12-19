function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const labels = {
  A: 'A · robots.txt',
  B: 'B · User-Agent',
  C: 'C · HTTP 402',
  'C-control': 'C · đối chứng',
};

function page(title, mode, body) {
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} · Agent Systems Notes</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <header class="bar">
    <a class="brand" href="/">Agent Systems Notes</a>
    <nav aria-label="Tệp chỉ dẫn">
      <a href="/robots.txt">robots.txt</a>
      <a href="/llms.txt">llms.txt</a>
    </nav>
  </header>
  <main>${body}</main>
  <footer class="footer"><span>Seminar E2</span><span>${escapeHtml(labels[mode])}</span></footer>
</body>
</html>\n`;
}

export function homePage(mode, articles) {
  const entries = [...articles.values()].map((article) => `
    <li class="entry">
      <h2><a href="${article.path}">${escapeHtml(article.title)}</a></h2>
      <p>${escapeHtml(article.summary)}</p>
      <span class="source">${escapeHtml(article.source)}</span>
    </li>`).join('');

  return page('Bài viết', mode, `
    <section class="intro" aria-labelledby="page-title">
      <h1 id="page-title">Phát triển AI agent</h1>
      <p>Bài viết về cách quan sát, đánh giá và điều phối các hệ thống agent.</p>
    </section>
    <ul class="entries">${entries}</ul>`);
}

export function articlePage(mode, article) {
  return page(article.title, mode, `
    <a class="back" href="/">← Tất cả bài viết</a>
    <article class="prose" lang="en">${article.rendered}</article>`);
}

export function paymentPage(mode, article, quote) {
  return page('Yêu cầu thanh toán', mode, `
    <a class="back" href="/">← Tất cả bài viết</a>
    <section class="payment" aria-labelledby="payment-title">
      <p class="status">HTTP 402</p>
      <h1 id="payment-title">Yêu cầu thanh toán</h1>
      <p>${escapeHtml(article.title)}</p>
      <dl><div><dt>Giá</dt><dd>${quote.amount} ${escapeHtml(quote.currency)}</dd></div></dl>
      <form action="${quote.payment_url}" method="post">
        <input type="hidden" name="quote_id" value="${escapeHtml(quote.quote_id)}">
        <button type="submit">Xác nhận thanh toán giả lập</button>
        <a href="/">Từ chối</a>
      </form>
    </section>`);
}

export function messagePage(mode, title, message, back = '/') {
  return page(title, mode, `
    <section class="payment">
      <h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p>
      <a class="back" href="${escapeHtml(back)}">← Quay lại</a>
    </section>`);
}

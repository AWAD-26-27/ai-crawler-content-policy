import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const quoteLifetime = 5 * 60 * 1000;
const accessLifetime = 15 * 60 * 1000;
const price = Object.freeze({ amount: 1, currency: 'demo-credit' });

export function createPayments({ signingKey = randomBytes(32), now = Date.now } = {}) {
  function signature(payload) {
    return createHmac('sha256', signingKey).update(payload).digest();
  }

  function sign(claims) {
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    return `${payload}.${signature(payload).toString('base64url')}`;
  }

  function readClaims(token, use) {
    if (typeof token !== 'string' || token.length > 2048) return null;

    const parts = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/.exec(token);
    if (!parts) return null;

    const [, payload, encodedSignature] = parts;
    const received = Buffer.from(encodedSignature, 'base64url');
    if (received.toString('base64url') !== encodedSignature) return null;
    if (!timingSafeEqual(signature(payload), received)) return null;

    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return claims.use === use ? claims : null;
  }

  function issueAccessToken(articleId, expiresAt = now() + accessLifetime) {
    return sign({ use: 'article', articleId, expiresAt });
  }

  function verifyArticleAccess(authorization, articleId) {
    const bearer = /^Bearer ([^\s]+)$/i.exec(authorization ?? '');
    if (!bearer) return false;

    const claims = readClaims(bearer[1], 'article');
    return claims !== null && claims.articleId === articleId && claims.expiresAt > now();
  }

  function createQuote(article, requestId, issuedAt = now()) {
    const expiresAt = issuedAt + quoteLifetime;
    const quoteId = sign({
      use: 'quote',
      articleId: article.id,
      expiresAt,
      amount: price.amount,
      currency: price.currency,
      requestId,
    });

    return {
      error: 'payment_required',
      simulated: true,
      article_url: article.path,
      quote_id: quoteId,
      ...price,
      expires_at: new Date(expiresAt).toISOString(),
      payment_url: '/payments/simulate',
    };
  }

  function redeemQuote(quoteId, articles) {
    const claims = readClaims(quoteId, 'quote');
    const article = claims && articles.get(claims.articleId);
    if (!article || claims.amount !== price.amount || claims.currency !== price.currency) {
      return { status: 400, data: { error: 'invalid_quote' } };
    }
    if (claims.expiresAt <= now()) {
      return { status: 410, data: { error: 'expired_quote' } };
    }

    // Redeeming the same quote again returns the same receipt and grant.
    const expiresAt = claims.expiresAt - quoteLifetime + accessLifetime;
    return {
      status: 200,
      data: {
        simulated: true,
        receipt_id: quoteId.split('.')[1],
        article_url: article.path,
        amount: claims.amount,
        currency: claims.currency,
        token_type: 'Bearer',
        access_token: issueAccessToken(article.id, expiresAt),
        expires_at: new Date(expiresAt).toISOString(),
      },
    };
  }

  return { createQuote, redeemQuote, issueAccessToken, verifyArticleAccess };
}

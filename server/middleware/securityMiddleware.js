/**
 * Apply baseline HTTP security headers without adding external runtime dependencies.
 * Keeps Cross-Origin-Opener-Policy compatible with popup auth/checkout flows and
 * Cross-Origin-Resource-Policy open for public /uploads product images.
 */
const securityHeaders = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Download-Options', 'noopen');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }

  next();
};

/**
 * Extract client IP cleanly when running behind proxies (e.g. Vercel).
 */
const getClientIp = (req) => {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
};

/**
 * Lightweight fixed-window per-IP rate limiter middleware with bounded map cleanup.
 * @param {{ windowMs: number, max: number, keyPrefix?: string, message?: string, skip?: (req: object) => boolean }} opts
 */
const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 100,
  keyPrefix = 'api',
  message = 'Too many requests, please try again later.',
  skip,
} = {}) => {
  const hits = new Map();
  let lastPrune = Date.now();

  return (req, res, next) => {
    if (skip && skip(req)) return next();

    const now = Date.now();
    if (now - lastPrune > windowMs || hits.size > 5000) {
      for (const [k, entry] of hits.entries()) {
        if (entry.resetAt <= now) hits.delete(k);
      }
      lastPrune = now;
    }

    const key = `${keyPrefix}:${getClientIp(req)}`;
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
    }

    entry.count += 1;
    hits.set(key, entry);

    const remaining = Math.max(0, max - entry.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ message });
    }

    next();
  };
};

module.exports = { securityHeaders, createRateLimiter };

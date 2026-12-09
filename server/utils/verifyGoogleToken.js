const crypto = require('crypto');

const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const VALID_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

let cachedCerts = null;
let certsExpiresAt = 0;

const base64UrlDecode = (str) => {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return Buffer.from(padded, 'base64');
};

/**
 * Fetch and cache Google's public JWK keys using Cache-Control max-age.
 */
const getGoogleJwks = async () => {
  if (cachedCerts && Date.now() < certsExpiresAt) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google public keys (HTTP ${res.status})`);
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  const data = await res.json();
  cachedCerts = data.keys || [];
  certsExpiresAt = Date.now() + maxAgeSec * 1000;
  return cachedCerts;
};

/**
 * Verify a Google Sign-In ID token (JWT) against Google's JWK public keys.
 * @param {string} idToken
 * @param {string} expectedAudience - GOOGLE_CLIENT_ID
 * @returns {Promise<object>} Verified token payload
 */
const verifyGoogleIdToken = async (idToken, expectedAudience) => {
  const parts = String(idToken).split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Google ID token');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Google token algorithm');
  }

  let keys = await getGoogleJwks();
  let jwk = keys.find((k) => k.kid === header.kid);

  // Refresh cache once in case Google rotated keys
  if (!jwk) {
    cachedCerts = null;
    keys = await getGoogleJwks();
    jwk = keys.find((k) => k.kid === header.kid);
  }

  if (!jwk) {
    throw new Error('Matching Google signing key not found');
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = base64UrlDecode(signatureB64);
  if (!verifier.verify(publicKey, signature)) {
    throw new Error('Invalid Google ID token signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!VALID_ISSUERS.has(payload.iss)) {
    throw new Error('Invalid Google token issuer');
  }
  if (payload.aud !== expectedAudience) {
    throw new Error('Google token audience mismatch');
  }
  if (!payload.exp || payload.exp < nowSec) {
    throw new Error('Google ID token has expired');
  }

  return payload;
};

module.exports = verifyGoogleIdToken;

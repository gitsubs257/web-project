const crypto = require('crypto');
const path = require('path');

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

/**
 * Read Razorpay credentials from environment variables.
 * In local dev, lazily reloads server/.env if keys were added after process startup.
 * Uses test mode whenever RAZORPAY_KEY_ID begins with `rzp_test_`.
 */
const getRazorpayCredentials = () => {
  if (!process.env.VERCEL && (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET)) {
    require('dotenv').config({ path: path.join(__dirname, '..', '.env'), override: true });
  }
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  return {
    keyId,
    keySecret,
    enabled: Boolean(keyId && keySecret),
    isTestMode: keyId.startsWith('rzp_test_'),
  };
};

/** Call Razorpay REST API with Basic Auth using Key ID and Key Secret. */
const razorpayRequest = async (endpoint, payload) => {
  const { keyId, keySecret, enabled } = getRazorpayCredentials();
  if (!enabled) {
    const err = new Error('Razorpay test API keys are not configured on the server.');
    err.status = 503;
    throw err;
  }

  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const res = await fetch(`${RAZORPAY_API_BASE}${endpoint}`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data?.error?.description ||
      data?.error?.reason ||
      `Razorpay request failed (HTTP ${res.status})`;
    const err = new Error(msg);
    err.status = res.status >= 400 && res.status < 500 ? 400 : 502;
    throw err;
  }

  return data;
};

/** Create a Razorpay order via /v1/orders (amount in paise). */
const createRazorpayOrder = async ({ amountPaise, currency = 'INR', receipt, notes = {} }) =>
  razorpayRequest('/orders', {
    amount: amountPaise,
    currency,
    receipt,
    notes,
  });

/** Trigger an automatic refund if stock was exhausted concurrently after payment. */
const refundRazorpayPayment = async ({ paymentId, amountPaise }) =>
  razorpayRequest(`/payments/${encodeURIComponent(paymentId)}/refund`, {
    amount: amountPaise,
  });

/**
 * Verify Razorpay Checkout payment signature using HMAC-SHA256.
 * Expected signature = HMAC_SHA256(`${razorpayOrderId}|${razorpayPaymentId}`, keySecret).
 */
const verifyRazorpaySignature = ({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) => {
  const { keySecret, enabled } = getRazorpayCredentials();
  if (!enabled || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  const sig = String(razorpaySignature).trim().toLowerCase();
  if (sig.length !== expected.length) {
    return false;
  }

  return crypto.timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expected, 'utf8'));
};

module.exports = {
  getRazorpayCredentials,
  createRazorpayOrder,
  refundRazorpayPayment,
  verifyRazorpaySignature,
};

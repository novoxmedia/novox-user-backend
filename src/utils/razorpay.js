import crypto from 'node:crypto';

/**
 * Razorpay helper. If keys aren't set, billing falls back to DEMO mode
 * (plans activate instantly) so the app works free during development.
 */

let _client = null;

export const isRazorpayConfigured = () =>
  !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

async function client() {
  if (_client) return _client;
  if (!isRazorpayConfigured()) return null;
  const { default: Razorpay } = await import('razorpay');
  _client = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
  return _client;
}

/** Create a Razorpay order. `amount` is in rupees (converted to paise here). */
export async function createOrder({ amount, currency = 'INR', receipt, notes }) {
  const c = await client();
  if (!c) return null;
  return c.orders.create({ amount: Math.round(amount * 100), currency, receipt, notes });
}

/** Fetch an order (used by the webhook to read the `notes` we stamped on it). */
export async function fetchOrder(orderId) {
  const c = await client();
  if (!c || !orderId) return null;
  try { return await c.orders.fetch(orderId); } catch { return null; }
}

/** Verify the checkout signature returned by Razorpay. */
export function verifySignature({ orderId, paymentId, signature }) {
  if (!process.env.RAZORPAY_KEY_SECRET) return false;
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeEqualHex(expected, signature);
}

export const isWebhookConfigured = () => !!process.env.RAZORPAY_WEBHOOK_SECRET;

/**
 * Verify a Razorpay webhook's `X-Razorpay-Signature` header against the RAW body.
 * Webhooks are how we reliably activate a plan even if the buyer closes the tab
 * after paying (the in-browser verify call may never run). Secret is set in the
 * Razorpay Dashboard → Settings → Webhooks and in RAZORPAY_WEBHOOK_SECRET.
 */
export function verifyWebhookSignature(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;
  if (!rawBody || !signature) return false;
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody));
  const expected = crypto.createHmac('sha256', secret).update(body).digest('hex');
  return timingSafeEqualHex(expected, signature);
}

/** Constant-time hex string compare that never throws on length mismatch. */
function timingSafeEqualHex(expected, got) {
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(got || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Confirm the money was actually captured (taken), not just authorized.
 * If the payment is only "authorized", capture it. Returns the payment so the
 * caller can read amount, fee and status. This is what guarantees real money moved.
 */
export async function ensureCaptured(paymentId) {
  const c = await client();
  if (!c) return { ok: false, reason: 'razorpay_not_configured' };

  let p = await c.payments.fetch(paymentId);
  if (p.status === 'authorized') {
    p = await c.payments.capture(paymentId, p.amount, p.currency);
  }
  return {
    ok: p.status === 'captured',
    status: p.status,
    payment: p,
    amount: p.amount,   // paise actually charged
    fee: p.fee,         // Razorpay fee in paise
    method: p.method,   // card | upi | netbanking | wallet
  };
}

import crypto from 'node:crypto';

/**
 * WhatsApp Business Cloud API (Meta) client.
 *
 * Set these in user-backend/.env to go live (see SETUP.md → WhatsApp):
 *   WHATSAPP_TOKEN            - access token (temp 24h, or permanent System User token)
 *   WHATSAPP_PHONE_NUMBER_ID  - the sending number's ID
 *   WHATSAPP_VERIFY_TOKEN     - any string you invent (used for webhook verification)
 *   WHATSAPP_APP_SECRET       - app secret (verifies webhook signatures)  [optional]
 *   WHATSAPP_API_VERSION      - default v21.0                            [optional]
 *
 * Without these, the bot/broadcasts stay in SIMULATION mode (nothing is sent).
 */

const API_VERSION = process.env.WHATSAPP_API_VERSION || 'v21.0';
const GRAPH = 'https://graph.facebook.com';

export const isWhatsAppConfigured = () =>
  !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

export const verifyToken = () => process.env.WHATSAPP_VERIFY_TOKEN || '';

/** Normalise a phone number to WhatsApp's format (digits only, e.g. 919876543210). */
export function normalizePhone(phone) {
  let p = String(phone || '').replace(/[^\d]/g, '');
  if (p.length === 10) p = '91' + p; // assume India if no country code
  return p;
}

async function postMessage(payload) {
  if (!isWhatsAppConfigured()) return { ok: false, reason: 'not_configured' };
  const url = `${GRAPH}/${API_VERSION}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', ...payload }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, status: res.status, error: data?.error?.message || 'send failed', data };
  return { ok: true, id: data?.messages?.[0]?.id, data };
}

/** Free-text reply (only allowed within the 24h customer-service window). */
export const sendText = (to, body) =>
  postMessage({ to: normalizePhone(to), type: 'text', text: { preview_url: false, body: String(body || '').slice(0, 4000) } });

/** Template message (required to INITIATE conversations / broadcasts). Must be pre-approved in Meta. */
export const sendTemplate = (to, name, lang = 'en', components = []) =>
  postMessage({ to: normalizePhone(to), type: 'template', template: { name, language: { code: lang }, ...(components.length ? { components } : {}) } });

/** Verify the X-Hub-Signature-256 header against the raw request body. */
export function verifySignature(rawBody, signatureHeader) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true; // not configured → skip (dev)
  if (!signatureHeader || !rawBody) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Pull the first text message (and sender) out of a webhook payload. */
export function parseIncoming(body) {
  try {
    const value = body?.entry?.[0]?.changes?.[0]?.value;
    const msg = value?.messages?.[0];
    if (!msg) return null;
    const profileName = value?.contacts?.[0]?.profile?.name || '';
    let text = '';
    if (msg.type === 'text') text = msg.text?.body || '';
    else if (msg.type === 'button') text = msg.button?.text || '';
    else if (msg.type === 'interactive') text = msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || '';
    return { from: msg.from, type: msg.type, text, name: profileName, phoneNumberId: value?.metadata?.phone_number_id };
  } catch {
    return null;
  }
}

/** Display info for the connection panel. */
export function whatsappInfo() {
  return {
    configured: isWhatsAppConfigured(),
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || null,
    apiVersion: API_VERSION,
    hasVerifyToken: !!process.env.WHATSAPP_VERIFY_TOKEN,
    hasAppSecret: !!process.env.WHATSAPP_APP_SECRET,
    ownerEmail: process.env.WHATSAPP_OWNER_EMAIL || null,
  };
}

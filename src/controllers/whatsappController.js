import AutoReply from '../models/AutoReply.js';
import WaMessage from '../models/WaMessage.js';
import User from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { matchRule, DEFAULT_REPLY } from '../utils/match.js';
import { isWhatsAppConfigured, verifyToken, sendText, sendTemplate, verifySignature, parseIncoming, whatsappInfo } from '../utils/whatsapp.js';

/** Which user's auto-reply rules to use for inbound messages (app-level single number). */
async function resolveOwner() {
  const email = process.env.WHATSAPP_OWNER_EMAIL;
  if (email) {
    const u = await User.findOne({ email: email.toLowerCase() });
    if (u) return u;
  }
  // fallback: the first user who has configured any auto-reply rules
  const rule = await AutoReply.findOne().sort({ createdAt: 1 });
  if (rule) return User.findById(rule.user);
  return null;
}

// GET /api/webhook/whatsapp  (PUBLIC) -> Meta webhook verification handshake
export const verifyWebhook = (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token && token === verifyToken()) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
};

// POST /api/webhook/whatsapp  (PUBLIC) -> incoming messages -> auto-reply
export const receiveWebhook = asyncHandler(async (req, res) => {
  // Always 200 quickly so Meta doesn't retry; do work after.
  res.sendStatus(200);

  if (!verifySignature(req.rawBody, req.headers['x-hub-signature-256'])) {
    console.warn('[WA] webhook signature mismatch — ignoring');
    return;
  }
  const incoming = parseIncoming(req.body);
  if (!incoming || !incoming.text) return; // statuses/other events — ignore

  try {
    const owner = await resolveOwner();
    // log inbound
    await WaMessage.create({ user: owner?._id, direction: 'in', contact: incoming.from, name: incoming.name, text: incoming.text, status: 'received' });

    if (!owner) return;
    const rules = await AutoReply.find({ user: owner._id });
    const matched = matchRule(rules, incoming.text);
    const reply = matched ? matched.response : DEFAULT_REPLY;

    const result = await sendText(incoming.from, reply);
    await WaMessage.create({
      user: owner._id, direction: 'out', contact: incoming.from, text: reply,
      rule: matched ? matched.name : 'default', kind: 'auto-reply',
      status: result.ok ? 'sent' : 'failed',
    });
    if (!result.ok) console.warn('[WA] auto-reply send failed:', result.error || result.reason);
  } catch (e) {
    console.error('[WA] webhook handling error:', e.message);
  }
});

// GET /api/whatsapp/status  (protected)
export const status = asyncHandler(async (req, res) => {
  const base = (process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, '');
  res.json({ success: true, ...whatsappInfo(), webhookUrl: `${base}/api/webhook/whatsapp` });
});

// POST /api/whatsapp/test  { to, text }  (protected) -> send a test message
export const sendTest = asyncHandler(async (req, res) => {
  if (!isWhatsAppConfigured()) { res.status(400); throw new Error('WhatsApp is not connected. Add your Meta keys in user-backend/.env first.'); }
  const { to, text } = req.body;
  if (!to) { res.status(400); throw new Error('Enter a recipient phone number (with country code).'); }
  const result = await sendText(to, text || 'Hello from NovoX Media 👋 your WhatsApp is connected!');
  await WaMessage.create({ user: req.user._id, direction: 'out', contact: to, text: text || 'test', kind: 'manual', status: result.ok ? 'sent' : 'failed' });
  if (!result.ok) { res.status(400); throw new Error(`Send failed: ${result.error || result.reason}. (Tip: the recipient must have messaged you in the last 24h, unless you use an approved template.)`); }
  res.json({ success: true, id: result.id });
});

// GET /api/whatsapp/log  (protected) -> recent live messages
export const getLog = asyncHandler(async (req, res) => {
  const items = await WaMessage.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50);
  res.json({ success: true, items });
});

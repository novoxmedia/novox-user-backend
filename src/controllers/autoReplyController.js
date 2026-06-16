import AutoReply from '../models/AutoReply.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateAutoReplies } from '../utils/ai.js';
import { loadBrand, brandPromptLine } from '../utils/brand.js';
import { matchRule } from '../utils/match.js';

// GET /api/autoreply
export const listRules = asyncHandler(async (req, res) => {
  const items = await AutoReply.find({ user: req.user._id }).sort({ isFallback: 1, order: 1, createdAt: 1 });
  res.json({ success: true, items });
});

// POST /api/autoreply
export const createRule = asyncHandler(async (req, res) => {
  const b = req.body || {};
  if (!b.response || !b.response.trim()) { res.status(400); throw new Error('A response message is required.'); }
  if (!b.isFallback && !(Array.isArray(b.keywords) && b.keywords.length)) { res.status(400); throw new Error('Add at least one trigger keyword.'); }
  const rule = await AutoReply.create({
    user: req.user._id,
    name: b.name || 'Untitled rule',
    keywords: (b.keywords || []).map((k) => String(k).trim().toLowerCase()).filter(Boolean),
    matchType: b.matchType || 'contains',
    response: b.response,
    active: b.active !== false,
    isFallback: !!b.isFallback,
    order: Number(b.order) || 0,
  });
  res.status(201).json({ success: true, rule });
});

// PATCH /api/autoreply/:id
export const updateRule = asyncHandler(async (req, res) => {
  const b = { ...req.body };
  if (Array.isArray(b.keywords)) b.keywords = b.keywords.map((k) => String(k).trim().toLowerCase()).filter(Boolean);
  const rule = await AutoReply.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, b, { new: true, runValidators: true });
  if (!rule) { res.status(404); throw new Error('Rule not found'); }
  res.json({ success: true, rule });
});

// DELETE /api/autoreply/:id
export const deleteRule = asyncHandler(async (req, res) => {
  await AutoReply.deleteOne({ _id: req.params.id, user: req.user._id });
  res.json({ success: true, message: 'Rule deleted' });
});

// POST /api/autoreply/suggest  -> AI-suggested rules (not saved)
export const suggestRules = asyncHandler(async (req, res) => {
  const brand = await loadBrand(req.user);
  const data = await generateAutoReplies({ business: brand.brand || req.user.company || req.user.name, faqs: req.body.faqs, brandInfo: brandPromptLine(brand) });
  res.json({ success: true, rules: data.rules || [] });
});

// POST /api/autoreply/simulate  { message }  -> what the bot would reply
export const simulateReply = asyncHandler(async (req, res) => {
  const rules = await AutoReply.find({ user: req.user._id });
  const matched = matchRule(rules, req.body.message);
  res.json({
    success: true,
    matched: matched ? { _id: matched._id, name: matched.name, isFallback: matched.isFallback } : null,
    reply: matched ? matched.response : "Thanks for your message! 🙌 We'll get back to you shortly. (Tip: add a fallback rule so the bot always replies.)",
  });
});

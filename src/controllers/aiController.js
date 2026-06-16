import Conversation from '../models/Conversation.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { chat, isAIConfigured } from '../utils/ai.js';
import { getPlan } from '../config/plans.js';
import { loadBrand, brandPromptLine } from '../utils/brand.js';

// GET /api/ai/status
export const aiStatus = asyncHandler(async (req, res) => {
  res.json({ success: true, configured: isAIConfigured(), assistant: 'Nova' });
});

// GET /api/ai/conversations
export const listConversations = asyncHandler(async (req, res) => {
  const items = await Conversation.find({ user: req.user._id })
    .sort({ updatedAt: -1 })
    .select('title updatedAt messages')
    .lean();
  // Send a light summary (last message preview) instead of full history.
  const summary = items.map((c) => ({
    _id: c._id,
    title: c.title,
    updatedAt: c.updatedAt,
    preview: c.messages?.[c.messages.length - 1]?.content?.slice(0, 80) || '',
    count: c.messages?.length || 0,
  }));
  res.json({ success: true, items: summary });
});

// GET /api/ai/conversations/:id
export const getConversation = asyncHandler(async (req, res) => {
  const convo = await Conversation.findOne({ _id: req.params.id, user: req.user._id });
  if (!convo) {
    res.status(404);
    throw new Error('Conversation not found');
  }
  res.json({ success: true, conversation: convo });
});

// DELETE /api/ai/conversations/:id
export const deleteConversation = asyncHandler(async (req, res) => {
  await Conversation.deleteOne({ _id: req.params.id, user: req.user._id });
  res.json({ success: true, message: 'Conversation deleted' });
});

// POST /api/ai/chat  { message, conversationId? }
export const sendMessage = asyncHandler(async (req, res) => {
  const { message, conversationId } = req.body;
  if (!message || !message.trim()) {
    res.status(400);
    throw new Error('Message is required');
  }

  const user = req.user;

  // Enforce monthly AI message limit by plan (unless unlimited / -1).
  user.rollUsage();
  const plan = getPlan(user.plan);
  const limit = plan?.limits?.aiMessagesPerMonth ?? 0;
  if (user.plan === 'none' || user.planStatus !== 'active') {
    res.status(403);
    throw new Error('Subscribe to a plan to chat with your 24/7 AI assistant.');
  }
  if (limit !== -1 && user.usage.aiMessages >= limit) {
    res.status(429);
    throw new Error(`You've reached your monthly limit of ${limit} AI messages. Upgrade your plan for more.`);
  }

  // Load or create the conversation.
  let convo;
  if (conversationId) {
    convo = await Conversation.findOne({ _id: conversationId, user: user._id });
  }
  if (!convo) {
    convo = await Conversation.create({
      user: user._id,
      title: message.slice(0, 40),
      messages: [],
    });
  }

  const history = convo.messages.map((m) => ({ role: m.role, content: m.content }));
  const brandInfo = brandPromptLine(await loadBrand(user));
  const reply = await chat({ user, history, message, brandInfo });

  convo.messages.push({ role: 'user', content: message });
  convo.messages.push({ role: 'assistant', content: reply });
  if (convo.messages.length === 2) convo.title = message.slice(0, 40);
  await convo.save();

  user.usage.aiMessages += 1;
  await user.save();

  res.json({ success: true, reply, conversationId: convo._id, title: convo.title });
});

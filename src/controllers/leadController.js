import Lead from '../models/Lead.js';
import { asyncHandler } from '../utils/asyncHandler.js';

// GET /api/leads  -> the signed-in client's own leads
export const listLeads = asyncHandler(async (req, res) => {
  const { stage } = req.query;
  const filter = { owner: req.user._id };
  if (stage) filter.stage = stage;
  const items = await Lead.find(filter).sort({ createdAt: -1 }).limit(200);
  res.json({ success: true, items });
});

// POST /api/leads
export const createLead = asyncHandler(async (req, res) => {
  const lead = await Lead.create({ ...req.body, owner: req.user._id });
  res.status(201).json({ success: true, lead });
});

// PATCH /api/leads/:id
export const updateLead = asyncHandler(async (req, res) => {
  const lead = await Lead.findOneAndUpdate(
    { _id: req.params.id, owner: req.user._id },
    req.body,
    { new: true, runValidators: true }
  );
  if (!lead) {
    res.status(404);
    throw new Error('Lead not found');
  }
  res.json({ success: true, lead });
});

// DELETE /api/leads/:id
export const deleteLead = asyncHandler(async (req, res) => {
  await Lead.deleteOne({ _id: req.params.id, owner: req.user._id });
  res.json({ success: true, message: 'Lead deleted' });
});

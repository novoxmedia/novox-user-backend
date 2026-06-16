import Service from '../models/Service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getPlan, PLAN_TIERS } from '../config/plans.js';

// GET /api/services  -> active services with a `locked` flag for the user's plan
export const listServices = asyncHandler(async (req, res) => {
  const services = await Service.find({ isActive: true }).sort({ order: 1, name: 1 });
  const userTier = req.user.plan === 'none' ? null : req.user.plan;
  const userRank = userTier ? PLAN_TIERS.indexOf(userTier) : -1;

  const items = services.map((s) => {
    const minRank = PLAN_TIERS.indexOf(s.minTier);
    const locked = userRank < minRank || req.user.planStatus !== 'active';
    return { ...s.toObject(), locked, minPlanName: getPlan(s.minTier)?.name };
  });

  res.json({ success: true, items });
});

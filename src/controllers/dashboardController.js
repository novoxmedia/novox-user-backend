import Post from '../models/Post.js';
import Banner from '../models/Banner.js';
import Lead from '../models/Lead.js';
import Conversation from '../models/Conversation.js';
import Campaign from '../models/Campaign.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getPlan } from '../config/plans.js';
import { liveMetrics } from '../utils/campaignSim.js';

// GET /api/dashboard  -> user's personal overview
export const getOverview = asyncHandler(async (req, res) => {
  const user = req.user;
  user.rollUsage();
  await user.save();

  const [postsScheduled, bannersCount, leadsCount, leadsWon, convoCount, upcoming, campaigns] = await Promise.all([
    Post.countDocuments({ user: user._id, status: 'scheduled' }),
    Banner.countDocuments({ user: user._id }),
    Lead.countDocuments({ owner: user._id }),
    Lead.countDocuments({ owner: user._id, stage: 'won' }),
    Conversation.countDocuments({ user: user._id }),
    Post.find({ user: user._id, scheduledFor: { $gte: new Date() } }).select('platform content scheduledFor status').sort({ scheduledFor: 1 }).limit(5),
    Campaign.find({ user: user._id }).select('channel status metrics projection launchedAt schedule audience budget').limit(200),
  ]);

  // Roll up live campaign performance (reach/clicks/leads/spend across all campaigns).
  let campaignsActive = 0, reach = 0, clicks = 0, campaignLeads = 0, spend = 0;
  for (const c of campaigns) {
    if (c.status === 'running' || c.status === 'scheduled') campaignsActive++;
    const m = liveMetrics(c);
    reach += (m.reach || 0) + (m.delivered || 0);
    clicks += (m.clicks || 0) + (m.replies || 0);
    campaignLeads += m.leads || 0;
    spend += m.spend || 0;
  }

  const plan = getPlan(user.plan);
  const limits = plan?.limits || {};

  res.json({
    success: true,
    overview: {
      plan: user.plan,
      planStatus: user.planStatus,
      planName: plan?.name || null,
      planRenewsAt: user.planRenewsAt,
      usage: user.usage,
      limits: {
        aiMessages: limits.aiMessagesPerMonth ?? 0,
        posts: limits.scheduledPostsPerMonth ?? 0,
        banners: limits.bannersPerMonth ?? 0,
      },
      stats: {
        postsScheduled, bannersCount, leadsCount, leadsWon, convoCount,
        campaignsTotal: campaigns.length, campaignsActive,
        campaignReach: reach, campaignClicks: clicks, campaignLeads,
        campaignSpend: Math.round(spend * 100) / 100,
      },
      upcoming,
    },
  });
});

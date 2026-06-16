import Post from '../models/Post.js';
import Campaign from '../models/Campaign.js';
import Lead from '../models/Lead.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { livePostMetrics } from '../utils/postSim.js';
import { liveMetrics } from '../utils/campaignSim.js';
import { generateInsights } from '../utils/ai.js';
import { loadBrand, brandPromptLine } from '../utils/brand.js';

const CHANNELS = ['instagram', 'facebook', 'whatsapp', 'google-ads'];
const dayKey = (d) => new Date(d).toISOString().slice(0, 10);

// GET /api/analytics?days=30
export const getAnalytics = asyncHandler(async (req, res) => {
  const days = Math.max(7, Math.min(90, Number(req.query.days) || 30));
  const since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - (days - 1));

  const [posts, campaigns, leads] = await Promise.all([
    Post.find({ user: req.user._id, status: 'published' }).limit(500),
    Campaign.find({ user: req.user._id }).limit(300),
    Lead.find({ owner: req.user._id }).select('stage source createdAt value').limit(1000),
  ]);

  // Per-day buckets
  const buckets = {};
  for (let i = 0; i < days; i++) { const d = new Date(since); d.setDate(since.getDate() + i); buckets[dayKey(d)] = { date: dayKey(d), reach: 0, engagement: 0, leads: 0, spend: 0 }; }

  const channelBreakdown = Object.fromEntries(CHANNELS.map((c) => [c, { reach: 0, engagement: 0, leads: 0, spend: 0, items: 0 }]));
  let totalReach = 0, totalEngagement = 0, totalLeads = 0, totalSpend = 0, totalViews = 0;

  const add = (when, channel, reach, engagement, leads, spend) => {
    totalReach += reach; totalEngagement += engagement; totalLeads += leads; totalSpend += spend;
    const cb = channelBreakdown[channel]; if (cb) { cb.reach += reach; cb.engagement += engagement; cb.leads += leads; cb.spend += spend; cb.items += 1; }
    const k = dayKey(when);
    if (buckets[k]) { buckets[k].reach += reach; buckets[k].engagement += engagement; buckets[k].leads += leads; buckets[k].spend += spend; }
  };

  const topPosts = [];
  for (const p of posts) {
    const m = livePostMetrics(p);
    const eng = (m.likes || 0) + (m.comments || 0) + (m.shares || 0);
    totalViews += m.views || 0;
    add(p.publishedAt || p.createdAt, p.platform, m.reach || 0, eng, 0, 0);
    topPosts.push({ id: String(p._id), channel: p.platform, title: (p.content || '').slice(0, 60), views: m.views || 0, engagement: eng, when: p.publishedAt });
  }
  for (const c of campaigns) {
    const m = liveMetrics(c);
    const ad = c.channel !== 'whatsapp';
    const reach = ad ? (m.reach || 0) : (m.delivered || 0);
    const eng = ad ? (m.clicks || 0) : (m.replies || 0);
    add(c.launchedAt || c.createdAt, c.channel, reach, eng, m.leads || 0, m.spend || 0);
    totalViews += ad ? (m.impressions || 0) : (m.read || 0);
  }

  topPosts.sort((a, b) => b.views - a.views);

  const leadsByStage = {}; const leadsBySource = {};
  for (const l of leads) {
    leadsByStage[l.stage] = (leadsByStage[l.stage] || 0) + 1;
    leadsBySource[l.source] = (leadsBySource[l.source] || 0) + 1;
  }

  const topChannel = Object.entries(channelBreakdown).sort((a, b) => (b[1].reach + b[1].engagement) - (a[1].reach + a[1].engagement))[0]?.[0];
  const kpis = {
    views: totalViews, reach: totalReach, engagement: totalEngagement,
    leads: totalLeads + leads.length, campaignLeads: totalLeads, crmLeads: leads.length,
    spend: Math.round(totalSpend * 100) / 100, posts: posts.length, campaigns: campaigns.length,
    engagementRate: totalReach > 0 ? Math.round((totalEngagement / totalReach) * 1000) / 10 : 0,
  };

  res.json({
    success: true,
    range: days,
    kpis,
    series: Object.values(buckets),
    channelBreakdown,
    topPosts: topPosts.slice(0, 5),
    leadsByStage,
    leadsBySource,
    topChannel,
  });
});

// POST /api/analytics/insights  -> Nova's AI summary of the numbers
export const getInsights = asyncHandler(async (req, res) => {
  const stats = req.body.stats || {};
  const brand = await loadBrand(req.user);
  const insights = await generateInsights({ stats, brandInfo: brandPromptLine(brand) });
  res.json({ success: true, insights });
});

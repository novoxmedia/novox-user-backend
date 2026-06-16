import Post from '../models/Post.js';
import Campaign from '../models/Campaign.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { livePostMetrics, engagementRate } from '../utils/postSim.js';
import { liveMetrics } from '../utils/campaignSim.js';
import { generateRepurpose } from '../utils/ai.js';
import { loadBrand, brandPromptLine } from '../utils/brand.js';

const CHANNEL_NAME = { whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', meta: 'Meta', 'google-ads': 'Google Ads' };
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const snippet = (s, n = 90) => { s = (s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };

/** Normalise a post into a unified feed item. */
function fromPost(p) {
  const m = p.status === 'published' ? livePostMetrics(p) : { views: 0, likes: 0, comments: 0, shares: 0, reach: 0, clicks: 0 };
  return {
    id: String(p._id), kind: 'post', type: 'post',
    channel: p.platform, channelName: CHANNEL_NAME[p.platform] || p.platform,
    title: snippet(p.content), status: p.status, media: p.mediaUrl || '',
    when: p.publishedAt || p.scheduledFor || p.createdAt,
    metrics: { views: m.views, likes: m.likes, comments: m.comments, shares: m.shares, reach: m.reach, clicks: m.clicks, leads: 0, spend: 0 },
    engagementRate: engagementRate(m),
  };
}

/** Normalise a campaign into a unified feed item (maps ad/broadcast metrics onto the shared shape). */
function fromCampaign(c) {
  const m = liveMetrics(c);
  const ad = c.channel !== 'whatsapp';
  const metrics = ad
    ? { views: m.impressions, likes: 0, comments: 0, shares: 0, reach: m.reach, clicks: m.clicks, leads: m.leads, spend: m.spend }
    : { views: m.read, likes: 0, comments: m.replies, shares: 0, reach: m.delivered, clicks: m.replies, leads: m.leads, spend: m.spend };
  return {
    id: String(c._id), kind: 'campaign', type: ad ? 'ad' : 'broadcast',
    channel: c.channel, channelName: CHANNEL_NAME[c.channel] || c.channel,
    title: c.name, status: c.status, objective: c.objective,
    when: c.launchedAt || c.schedule?.startAt || c.createdAt,
    metrics,
  };
}

// GET /api/content  -> unified feed of all posts + campaigns, with KPI rollup
export const getFeed = asyncHandler(async (req, res) => {
  const [posts, campaigns] = await Promise.all([
    Post.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(200),
    Campaign.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(200),
  ]);

  const items = [...posts.map(fromPost), ...campaigns.map(fromCampaign)];

  const liveStatuses = new Set(['published', 'running', 'completed', 'paused']);
  const upcomingStatuses = new Set(['scheduled', 'draft']);

  const published = items.filter((i) => liveStatuses.has(i.status)).sort((a, b) => new Date(b.when) - new Date(a.when));
  const upcoming = items.filter((i) => upcomingStatuses.has(i.status)).sort((a, b) => new Date(a.when) - new Date(b.when));

  const today0 = startOfToday();
  const today = published.filter((i) => new Date(i.when) >= today0);

  const sum = (arr, f) => arr.reduce((a, i) => a + f(i), 0);
  const kpis = {
    views: sum(published, (i) => i.metrics.views),
    likes: sum(published, (i) => i.metrics.likes),
    comments: sum(published, (i) => i.metrics.comments),
    shares: sum(published, (i) => i.metrics.shares),
    reach: sum(published, (i) => i.metrics.reach),
    clicks: sum(published, (i) => i.metrics.clicks),
    leads: sum(published, (i) => i.metrics.leads),
    spend: Math.round(sum(published, (i) => i.metrics.spend) * 100) / 100,
    publishedCount: published.length,
    upcomingCount: upcoming.length,
    todayCount: today.length,
  };

  res.json({ success: true, kpis, today, published, upcoming });
});

// POST /api/content/repurpose  { idea, platforms }  -> one idea rewritten per platform (not saved)
export const repurpose = asyncHandler(async (req, res) => {
  const { idea, platforms } = req.body;
  if (!idea || !idea.trim()) { res.status(400); throw new Error('Give an idea to repurpose.'); }
  const list = Array.isArray(platforms) && platforms.length ? platforms : ['instagram', 'facebook', 'whatsapp'];
  const brand = await loadBrand(req.user);
  const data = await generateRepurpose({ idea, platforms: list, brandInfo: brandPromptLine(brand) });
  res.json({ success: true, posts: data.posts || [] });
});

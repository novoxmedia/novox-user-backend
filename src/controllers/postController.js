import Post from '../models/Post.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getPlan } from '../config/plans.js';
import { projectPost, livePostMetrics, postProgress, engagementRate } from '../utils/postSim.js';
import { generateContentPlan } from '../utils/ai.js';
import { loadBrand, brandPromptLine } from '../utils/brand.js';
import { isFacebookConfigured, isInstagramConfigured, publishToFacebook, publishToInstagram, publicImageUrl } from '../utils/meta.js';

/**
 * Try to REALLY publish a post to Facebook/Instagram via the Meta Graph API.
 * Always falls back to simulation (engagement is still projected) and records why,
 * so the app keeps working whether or not Meta keys are set. Mutates `post`.
 */
async function attemptRealPublish(post) {
  post.publishMode = 'simulated';
  post.externalId = '';
  post.externalUrl = '';
  post.publishError = '';
  try {
    if (post.platform === 'facebook' && isFacebookConfigured()) {
      const r = await publishToFacebook(post.content, post.mediaUrl);
      if (r.ok) { post.publishMode = 'live'; post.externalId = r.id || ''; post.externalUrl = r.url || ''; }
      else post.publishError = r.error || 'Facebook publish failed — saved as a simulation.';
    } else if (post.platform === 'instagram' && isInstagramConfigured()) {
      if (!publicImageUrl(post.mediaUrl)) {
        post.publishError = 'Instagram needs a public image URL (http/https link) — saved as a simulation.';
      } else {
        const r = await publishToInstagram(post.content, post.mediaUrl);
        if (r.ok) { post.publishMode = 'live'; post.externalId = r.id || ''; post.externalUrl = r.url || ''; }
        else post.publishError = r.error || 'Instagram publish failed — saved as a simulation.';
      }
    }
  } catch (e) {
    post.publishError = e.message || 'publish error';
  }
}

/** Best-engagement posting slots: 2/day (11:00 & 19:00), starting tomorrow. */
function nextSlots(count) {
  const hours = [11, 19];
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  return Array.from({ length: count }, (_, i) => {
    const slot = new Date(base);
    slot.setDate(base.getDate() + 1 + Math.floor(i / hours.length));
    slot.setHours(hours[i % hours.length], 0, 0, 0);
    return slot;
  });
}

/** Refresh the live engagement snapshot for a published post and persist. Returns a plain object. */
async function syncPost(p) {
  if (p.status === 'published') {
    p.metrics = livePostMetrics(p);
    await p.save();
  }
  const obj = p.toObject();
  obj.engagementRate = engagementRate(p.metrics || {});
  obj.maturity = Math.round(postProgress(p) * 100);
  return obj;
}

// GET /api/posts
export const listPosts = asyncHandler(async (req, res) => {
  const docs = await Post.find({ user: req.user._id }).sort({ scheduledFor: 1, createdAt: -1 }).limit(100);
  const items = [];
  for (const p of docs) items.push(await syncPost(p));
  res.json({ success: true, items });
});

// POST /api/posts  { platform, content, scheduledFor, mediaUrl, publishNow }
export const createPost = asyncHandler(async (req, res) => {
  const { platform, content, scheduledFor, mediaUrl, publishNow } = req.body;
  if (!platform || !content) {
    res.status(400);
    throw new Error('Platform and content are required');
  }

  const user = req.user;
  user.rollUsage();
  const limit = getPlan(user.plan)?.limits?.scheduledPostsPerMonth ?? 0;
  if (limit !== -1 && user.usage.scheduledPosts >= limit) {
    res.status(429);
    throw new Error(`You've reached your monthly post limit (${limit}). Upgrade for more.`);
  }

  const post = new Post({
    user: user._id,
    platform,
    content,
    mediaUrl: mediaUrl || '',
    scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
    status: publishNow ? 'published' : scheduledFor ? 'scheduled' : 'draft',
  });

  if (publishNow) {
    post.publishedAt = new Date();
    await attemptRealPublish(post); // real FB/IG post when Meta keys are set, else simulated
    post.projection = projectPost(post);
    post.metrics = livePostMetrics(post);
  }
  await post.save();

  user.usage.scheduledPosts += 1;
  await user.save();

  res.status(201).json({ success: true, post: await syncPost(post) });
});

// POST /api/posts/:id/publish  -> publish a draft/scheduled post right now
export const publishPost = asyncHandler(async (req, res) => {
  const post = await Post.findOne({ _id: req.params.id, user: req.user._id });
  if (!post) { res.status(404); throw new Error('Post not found'); }
  if (post.status === 'published') { res.status(400); throw new Error('Post is already published.'); }
  post.status = 'published';
  post.publishedAt = new Date();
  await attemptRealPublish(post); // real FB/IG post when Meta keys are set, else simulated
  post.projection = projectPost(post);
  post.metrics = livePostMetrics(post);
  await post.save();
  res.json({ success: true, post: await syncPost(post) });
});

// POST /api/posts/auto-plan  { count, platforms, goal, topic }  -> AI content plan + suggested times (NOT saved)
export const autoPlan = asyncHandler(async (req, res) => {
  const n = Math.max(1, Math.min(14, Number(req.body.count) || 5));
  const platforms = Array.isArray(req.body.platforms) && req.body.platforms.length ? req.body.platforms : ['instagram', 'facebook'];
  const brand = await loadBrand(req.user);
  const plan = await generateContentPlan({ count: n, platforms, goal: req.body.goal, brand: brand.brand || req.user.company || req.user.name, topic: req.body.topic, brandInfo: brandPromptLine(brand) });
  const slots = nextSlots(n);
  const posts = (plan.posts || []).slice(0, n).map((p, i) => ({
    platform: p.platform || platforms[i % platforms.length],
    content: p.content + (Array.isArray(p.hashtags) && p.hashtags.length ? `\n\n${p.hashtags.map((h) => (h.startsWith('#') ? h : '#' + h)).join(' ')}` : ''),
    idea: p.idea || '',
    scheduledFor: slots[i],
  }));
  res.json({ success: true, posts });
});

// POST /api/posts/auto-schedule  { posts: [{platform, content, scheduledFor}] }  -> bulk-create scheduled posts
export const autoSchedule = asyncHandler(async (req, res) => {
  const posts = (Array.isArray(req.body.posts) ? req.body.posts : []).filter((p) => p && p.content && p.content.trim());
  if (!posts.length) { res.status(400); throw new Error('No posts to schedule.'); }

  const user = req.user;
  user.rollUsage();
  const limit = getPlan(user.plan)?.limits?.scheduledPostsPerMonth ?? 0;
  if (limit !== -1 && user.usage.scheduledPosts + posts.length > limit) {
    res.status(429);
    throw new Error(`That would exceed your monthly post limit (${limit}). You've used ${user.usage.scheduledPosts}. Upgrade for more.`);
  }

  const docs = posts.map((p) => ({
    user: user._id,
    platform: p.platform || 'instagram',
    content: p.content,
    scheduledFor: p.scheduledFor ? new Date(p.scheduledFor) : null,
    status: p.scheduledFor ? 'scheduled' : 'draft',
  }));
  const created = await Post.insertMany(docs);

  user.usage.scheduledPosts += posts.length;
  await user.save();

  res.status(201).json({ success: true, created: created.length, posts: created });
});

// PATCH /api/posts/:id  { content, platform, scheduledFor }  -> edit / reschedule (used by the calendar)
export const updatePost = asyncHandler(async (req, res) => {
  const post = await Post.findOne({ _id: req.params.id, user: req.user._id });
  if (!post) { res.status(404); throw new Error('Post not found'); }
  const b = req.body || {};
  if (typeof b.content === 'string') post.content = b.content;
  if (b.platform) post.platform = b.platform;
  if ('scheduledFor' in b) {
    post.scheduledFor = b.scheduledFor ? new Date(b.scheduledFor) : null;
    if (post.status !== 'published') post.status = post.scheduledFor ? 'scheduled' : 'draft';
  }
  await post.save();
  res.json({ success: true, post: await syncPost(post) });
});

// DELETE /api/posts/:id
export const deletePost = asyncHandler(async (req, res) => {
  await Post.deleteOne({ _id: req.params.id, user: req.user._id });
  res.json({ success: true, message: 'Post deleted' });
});

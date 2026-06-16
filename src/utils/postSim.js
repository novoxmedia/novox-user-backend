/**
 * Organic post engagement simulation.
 *
 * Real per-post views/likes/comments come from the Instagram Graph API, Facebook
 * Pages API, etc. — which need a connected, approved business account. Until that's
 * wired, published posts accrue realistic, deterministic engagement that grows over
 * the first ~48h after publishing and then plateaus. Pure + deterministic (no
 * Math.random) so numbers only move with time.
 */

const HOUR = 3600000;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const round = (n) => Math.round(n);

function seedFrac(id) {
  const s = String(id || 'seed');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
}

// Baseline reach per post by platform (a single account's organic reach).
const PLATFORM_REACH = { instagram: 1400, facebook: 1100, whatsapp: 600, 'google-ads': 0 };

/** Final engagement a post should reach at maturity (~48h). */
export function projectPost(post) {
  const j = 0.7 + seedFrac(post._id) * 0.8; // 0.7..1.5 per-post variation
  const base = PLATFORM_REACH[post.platform] ?? 1000;
  const reach = round(base * j);
  const views = round(reach * (1.1 + seedFrac(post._id + 'v') * 0.6)); // views >= reach
  const likes = round(views * (0.05 + seedFrac(post._id + 'l') * 0.05)); // 5–10% like rate
  const comments = round(likes * (0.06 + seedFrac(post._id + 'c') * 0.06));
  const shares = round(likes * (0.04 + seedFrac(post._id + 's') * 0.05));
  const clicks = round(views * (0.02 + seedFrac(post._id + 'k') * 0.03));
  return { views, likes, comments, shares, reach, clicks };
}

/** 0..1 maturity since publish; ~80% within first 12h, full by ~48h. */
export function postProgress(post, now = Date.now()) {
  if (post.status !== 'published' || !post.publishedAt) return 0;
  const elapsed = now - new Date(post.publishedAt).getTime();
  if (elapsed <= 0) return 0;
  const hours = elapsed / HOUR;
  // Saturating curve: fast early, plateau by 48h.
  return clamp(1 - Math.exp(-hours / 10), 0, 1);
}

/** Live engagement for a published post (else zeros). */
export function livePostMetrics(post, now = Date.now()) {
  if (post.status !== 'published') return { views: 0, likes: 0, comments: 0, shares: 0, reach: 0, clicks: 0 };
  const proj = post.projection && post.projection.views ? post.projection : projectPost(post);
  const f = clamp(0.08 + 0.92 * postProgress(post, now), 0, 1); // small burst on publish
  return {
    views: round((proj.views || 0) * f),
    likes: round((proj.likes || 0) * f),
    comments: round((proj.comments || 0) * f),
    shares: round((proj.shares || 0) * f),
    reach: round((proj.reach || 0) * f),
    clicks: round((proj.clicks || 0) * f),
  };
}

export const engagementRate = (m) =>
  m.views > 0 ? Math.round(((m.likes + m.comments + m.shares) / m.views) * 1000) / 10 : 0;

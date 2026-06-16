/**
 * Campaign simulation engine.
 *
 * Real WhatsApp Business / Meta Ads / Google Ads delivery needs verified, paid
 * business accounts and API approval — not available during the free launch
 * window. So campaigns run against a deterministic, realistic SIMULATION:
 * the AI does the real creative work, and delivery/ad metrics are projected
 * from budget + audience + objective and ramped over the campaign schedule.
 *
 * Everything here is pure + deterministic (no Math.random), so the same
 * campaign always yields the same numbers and metrics only move with time.
 */

const DAY = 86400000;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const round = (n) => Math.round(n);

/** Stable 0..1 pseudo-jitter derived from an id string (keeps campaigns from looking identical). */
function seedFrac(id) {
  const s = String(id || 'seed');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000; // 0.000 .. 0.999
}

export const isAd = (channel) => channel !== 'whatsapp';

/** Per-channel/objective benchmarks used to project results. */
function benchmarks(channel, objective) {
  // CPM (₹ per 1000 impressions), CTR, and click→lead conversion ranges by channel.
  const base = {
    instagram: { cpm: 70, ctr: 0.014, conv: 0.07, freq: 2.2 },
    facebook: { cpm: 55, ctr: 0.012, conv: 0.08, freq: 2.4 },
    meta: { cpm: 62, ctr: 0.013, conv: 0.075, freq: 2.6 }, // Facebook + Instagram combined
    'google-ads': { cpm: 110, ctr: 0.035, conv: 0.06, freq: 1.6 },
  }[channel] || { cpm: 70, ctr: 0.014, conv: 0.07, freq: 2.2 };

  // Objective tilts the funnel: awareness => cheap reach, leads/sales => higher intent.
  const tilt = {
    awareness: { cpm: 0.7, ctr: 0.7, conv: 0.4 },
    traffic: { cpm: 0.95, ctr: 1.25, conv: 0.7 },
    engagement: { cpm: 0.85, ctr: 1.1, conv: 0.6 },
    leads: { cpm: 1.1, ctr: 1.0, conv: 1.4 },
    messages: { cpm: 1.05, ctr: 1.1, conv: 1.3 },
    sales: { cpm: 1.2, ctr: 0.95, conv: 1.5 },
  }[objective] || { cpm: 1, ctr: 1, conv: 1 };

  return {
    cpm: base.cpm * tilt.cpm,
    ctr: base.ctr * tilt.ctr,
    conv: base.conv * tilt.conv,
    freq: base.freq,
  };
}

/**
 * Estimate the reachable audience for an ad campaign from targeting.
 * Rough India-scale numbers so the picker feels alive.
 */
export function estimateAudience({ locations = [], ageMin = 18, ageMax = 55, gender = 'all', interests = [] }) {
  const locCount = Math.max(1, locations.length);
  let size = locCount * 900000; // ~0.9M reachable per location
  size *= clamp((ageMax - ageMin) / 40, 0.25, 1.6); // age span
  if (gender !== 'all') size *= 0.52;
  if (interests.length) size *= clamp(1 - interests.length * 0.12, 0.35, 1); // narrower interests → smaller
  return clamp(round(size), 8000, 50000000);
}

/**
 * Project the FINAL totals a campaign should reach at 100% completion.
 * For WhatsApp: based on recipient count. For ads: based on budget + audience.
 */
export function projectMetrics(c) {
  const j = 0.85 + seedFrac(c._id) * 0.3; // 0.85..1.15 per-campaign variation

  if (c.channel === 'whatsapp') {
    const sent = Math.max(0, round(c.audience?.recipientCount || 0));
    const delivered = round(sent * 0.965);
    const read = round(delivered * (0.74 + seedFrac(c._id) * 0.12)); // 74–86% read
    const replies = round(read * 0.11 * j);
    const leads = round(replies * 0.42);
    const spend = round(sent * (c.budget?.perMessage || 0) * 100) / 100;
    return { sent, delivered, read, replies, reach: delivered, impressions: read, clicks: replies, leads, spend };
  }

  // Ad channels
  const b = benchmarks(c.channel, c.objective);
  const budget = Math.max(0, c.budget?.total || 0);
  const audience = Math.max(1, c.audience?.size || estimateAudience(c.audience || {}));

  let impressions = (budget / b.cpm) * 1000 * j;
  impressions = Math.min(impressions, audience * b.freq); // can't exceed audience × frequency
  const reach = round(impressions / b.freq);
  const clicks = round(impressions * b.ctr);
  const leads = round(clicks * b.conv);
  const spend = budget; // full budget spent by completion
  return { sent: 0, delivered: 0, read: 0, replies: 0, reach, impressions: round(impressions), clicks, leads, spend };
}

/** How far through its run a campaign is (0..1). Drafts/scheduled => 0. */
export function progressFraction(c, now = Date.now()) {
  if (c.status === 'draft' || c.status === 'scheduled') return 0;
  if (c.status === 'completed') return 1;
  const start = c.launchedAt ? new Date(c.launchedAt).getTime() : (c.schedule?.startAt ? new Date(c.schedule.startAt).getTime() : now);
  const defaultDur = c.channel === 'whatsapp' ? DAY : 7 * DAY;
  const end = c.schedule?.endAt ? new Date(c.schedule.endAt).getTime() : start + defaultDur;
  if (now <= start) return 0;
  if (now >= end) return 1;
  return clamp((now - start) / (end - start), 0, 1);
}

// Fast-at-first, slows down — feels like a real delivery ramp.
const easeOut = (p) => 1 - (1 - p) * (1 - p);

/**
 * Live metrics for the current moment. We show an initial burst immediately on
 * launch (first delivery batch) then ramp to the projection, so a freshly
 * launched campaign never looks empty.
 */
export function liveMetrics(c, now = Date.now()) {
  const proj = c.projection || projectMetrics(c);
  if (c.status === 'draft' || c.status === 'scheduled') {
    return { sent: 0, delivered: 0, read: 0, replies: 0, reach: 0, impressions: 0, clicks: 0, leads: 0, spend: 0 };
  }
  const p = progressFraction(c, now);
  // WhatsApp sends fast (big initial burst); ads warm up more gradually.
  const burst = c.channel === 'whatsapp' ? 0.55 : 0.12;
  const f = c.status === 'completed' ? 1 : clamp(burst + (1 - burst) * easeOut(p), 0, 1);

  const m = {};
  for (const k of ['sent', 'delivered', 'read', 'replies', 'reach', 'impressions', 'clicks', 'leads']) {
    m[k] = round((proj[k] || 0) * f);
  }
  m.spend = Math.round((proj.spend || 0) * f * 100) / 100;
  return m;
}

/** Derived rates for display (CTR, read rate, cost per lead, etc.). */
export function derivedRates(channel, m) {
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
  if (channel === 'whatsapp') {
    return {
      deliveryRate: pct(m.delivered, m.sent),
      readRate: pct(m.read, m.delivered),
      replyRate: pct(m.replies, m.read),
      costPerLead: m.leads > 0 ? Math.round((m.spend / m.leads) * 100) / 100 : 0,
    };
  }
  return {
    ctr: pct(m.clicks, m.impressions),
    costPerClick: m.clicks > 0 ? Math.round((m.spend / m.clicks) * 100) / 100 : 0,
    costPerLead: m.leads > 0 ? Math.round((m.spend / m.leads) * 100) / 100 : 0,
    frequency: m.reach > 0 ? Math.round((m.impressions / m.reach) * 10) / 10 : 0,
  };
}

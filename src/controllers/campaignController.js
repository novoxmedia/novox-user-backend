import Campaign from '../models/Campaign.js';
import Lead from '../models/Lead.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { hasCapability } from '../config/plans.js';
import { generateCampaignCopy } from '../utils/ai.js';
import { loadBrand, brandPromptLine } from '../utils/brand.js';
import { isWhatsAppConfigured, sendTemplate } from '../utils/whatsapp.js';
import WaMessage from '../models/WaMessage.js';
import { estimateAudience, projectMetrics, liveMetrics, derivedRates, progressFraction, isAd } from '../utils/campaignSim.js';

const CHANNEL_CAPABILITY = {
  whatsapp: 'whatsappMarketing',
  instagram: 'instagramMarketing',
  facebook: 'facebookMarketing',
  meta: 'facebookMarketing', // Facebook + Instagram (in every tier)
  'google-ads': 'googleAds',
};
const CHANNEL_NAME = { whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', meta: 'Meta', 'google-ads': 'Google Ads' };

/** Throw 403 unless the user's active plan includes this channel. */
function assertChannelAllowed(user, channel) {
  const cap = CHANNEL_CAPABILITY[channel];
  if (!cap) { const e = new Error('Unknown channel'); e.status = 400; throw e; }
  if (user.plan === 'none' || user.planStatus !== 'active') {
    const e = new Error('This feature requires an active subscription.'); e.status = 403; throw e;
  }
  if (!hasCapability(user.plan, cap)) {
    const e = new Error(`${CHANNEL_NAME[channel]} campaigns aren't included in your ${user.plan} plan. Upgrade to unlock them.`);
    e.status = 403; throw e;
  }
}

/** Recompute the live snapshot, auto-complete if the run is over, and persist. Returns a plain object. */
async function syncCampaign(c) {
  if (c.status === 'running') {
    const p = progressFraction(c);
    c.metrics = liveMetrics(c);
    if (p >= 1) {
      c.status = 'completed';
      c.completedAt = new Date();
      c.events.push({ type: 'completed', note: 'Campaign finished its run.' });
    }
    await c.save();
  }
  const obj = c.toObject();
  obj.rates = derivedRates(c.channel, c.metrics);
  obj.progress = Math.round(progressFraction(c) * 100);
  return obj;
}

// GET /api/campaigns
export const listCampaigns = asyncHandler(async (req, res) => {
  const docs = await Campaign.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(100);
  const items = [];
  for (const c of docs) items.push(await syncCampaign(c));
  res.json({ success: true, items });
});

// GET /api/campaigns/:id
export const getCampaign = asyncHandler(async (req, res) => {
  const c = await Campaign.findOne({ _id: req.params.id, user: req.user._id });
  if (!c) { res.status(404); throw new Error('Campaign not found'); }
  res.json({ success: true, campaign: await syncCampaign(c) });
});

// POST /api/campaigns/estimate  { channel, audience }  -> audience reach + projected results (no save)
export const estimateCampaign = asyncHandler(async (req, res) => {
  const { channel = 'instagram', audience = {}, budget = {}, objective = 'leads', recipientCount = 0, perMessage = 0 } = req.body;
  if (channel === 'whatsapp') {
    const draft = { channel, objective, _id: 'preview', audience: { recipientCount }, budget: { perMessage } };
    return res.json({ success: true, audienceSize: recipientCount, projection: projectMetrics(draft) });
  }
  const size = estimateAudience(audience);
  const draft = { channel, objective, _id: 'preview', audience: { ...audience, size }, budget };
  res.json({ success: true, audienceSize: size, projection: projectMetrics(draft) });
});

// POST /api/campaigns/draft-copy  { channel, objective, product, brand, tone, audience }
export const draftCopy = asyncHandler(async (req, res) => {
  const { channel = 'instagram' } = req.body;
  assertChannelAllowed(req.user, channel);
  const brand = await loadBrand(req.user);
  const copy = await generateCampaignCopy({ ...req.body, channel, brand: req.body.brand || brand.brand || req.user.company, tone: req.body.tone || brand.voice, brandInfo: brandPromptLine(brand) });
  res.json({ success: true, copy });
});

// POST /api/campaigns  { ...campaign, launch?:bool }
export const createCampaign = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const channel = b.channel || 'instagram';
  assertChannelAllowed(req.user, channel);
  if (!b.name || !b.name.trim()) { res.status(400); throw new Error('Give your campaign a name.'); }

  const ad = isAd(channel);
  const audience = b.audience || {};
  if (ad) audience.size = estimateAudience(audience);

  const c = new Campaign({
    user: req.user._id,
    name: b.name.trim(),
    channel,
    format: ad ? 'ad' : 'broadcast',
    objective: b.objective || (channel === 'whatsapp' ? 'messages' : 'leads'),
    audience,
    placements: Array.isArray(b.placements) ? b.placements : [],
    templateName: b.templateName || '',
    templateLang: b.templateLang || 'en',
    creative: b.creative || {},
    budget: b.budget || {},
    schedule: {
      startAt: b.schedule?.startAt ? new Date(b.schedule.startAt) : null,
      endAt: b.schedule?.endAt ? new Date(b.schedule.endAt) : null,
    },
    status: 'draft',
    events: [{ type: 'created', note: 'Campaign created.' }],
  });

  if (b.launch) doLaunch(c);
  await c.save();
  if (b.launch) await maybeRealWhatsAppSend(c, req.user);
  res.status(201).json({ success: true, campaign: await syncCampaign(c) });
});

/**
 * If a WhatsApp broadcast is launched, an approved template is set, AND WhatsApp is
 * connected, send the template for real to the user's leads that have a phone number.
 * Otherwise the campaign stays simulated. Capped to 50 recipients for safety.
 */
async function maybeRealWhatsAppSend(c, user) {
  if (c.channel !== 'whatsapp' || !c.templateName || !isWhatsAppConfigured()) return;
  const leads = await Lead.find({ owner: user._id, phone: { $ne: '' } }).select('phone name').limit(50);
  if (!leads.length) {
    c.events.push({ type: 'note', note: 'No leads with phone numbers to broadcast to. Add WhatsApp leads first.' });
    await c.save();
    return;
  }
  let sent = 0, failed = 0;
  for (const l of leads) {
    const r = await sendTemplate(l.phone, c.templateName, c.templateLang || 'en');
    if (r.ok) sent++; else failed++;
    await WaMessage.create({ user: user._id, direction: 'out', contact: l.phone, name: l.name, text: `[template: ${c.templateName}]`, kind: 'broadcast', status: r.ok ? 'sent' : 'failed' });
  }
  c.realSend = true;
  c.metrics.sent = sent;
  c.metrics.delivered = sent;
  c.events.push({ type: 'note', note: `📣 Live WhatsApp broadcast sent: ${sent} delivered${failed ? `, ${failed} failed` : ''} via template "${c.templateName}".` });
  await c.save();
}

/** Move a campaign into the running/scheduled state and lock in its projection. */
function doLaunch(c) {
  const now = new Date();
  const startAt = c.schedule?.startAt && new Date(c.schedule.startAt) > now ? new Date(c.schedule.startAt) : now;
  c.launchedAt = startAt;
  c.schedule.startAt = startAt;
  if (!c.schedule.endAt) {
    const dur = c.channel === 'whatsapp' ? 86400000 : 7 * 86400000;
    c.schedule.endAt = new Date(startAt.getTime() + dur);
  }
  c.projection = projectMetrics(c);
  c.status = startAt > now ? 'scheduled' : 'running';
  c.metrics = liveMetrics(c);
  c.events.push({ type: 'launched', note: c.status === 'scheduled' ? `Scheduled to start ${startAt.toLocaleString('en-IN')}.` : 'Campaign is now live.' });
}

// POST /api/campaigns/:id/launch
export const launchCampaign = asyncHandler(async (req, res) => {
  const c = await Campaign.findOne({ _id: req.params.id, user: req.user._id });
  if (!c) { res.status(404); throw new Error('Campaign not found'); }
  assertChannelAllowed(req.user, c.channel);
  if (c.status === 'running' || c.status === 'completed') { res.status(400); throw new Error(`Campaign is already ${c.status}.`); }
  doLaunch(c);
  await c.save();
  await maybeRealWhatsAppSend(c, req.user);
  res.json({ success: true, campaign: await syncCampaign(c) });
});

// POST /api/campaigns/:id/pause
export const pauseCampaign = asyncHandler(async (req, res) => {
  const c = await Campaign.findOne({ _id: req.params.id, user: req.user._id });
  if (!c) { res.status(404); throw new Error('Campaign not found'); }
  if (c.status !== 'running' && c.status !== 'scheduled') { res.status(400); throw new Error('Only a running campaign can be paused.'); }
  c.metrics = liveMetrics(c);
  c.status = 'paused';
  c.events.push({ type: 'paused', note: 'Campaign paused.' });
  await c.save();
  res.json({ success: true, campaign: await syncCampaign(c) });
});

// POST /api/campaigns/:id/resume
export const resumeCampaign = asyncHandler(async (req, res) => {
  const c = await Campaign.findOne({ _id: req.params.id, user: req.user._id });
  if (!c) { res.status(404); throw new Error('Campaign not found'); }
  if (c.status !== 'paused') { res.status(400); throw new Error('Only a paused campaign can be resumed.'); }
  // Extend the end so remaining work still has time to deliver.
  const now = Date.now();
  if (!c.schedule.endAt || new Date(c.schedule.endAt).getTime() <= now) {
    const dur = c.channel === 'whatsapp' ? 43200000 : 3 * 86400000;
    c.schedule.endAt = new Date(now + dur);
  }
  c.status = 'running';
  c.events.push({ type: 'resumed', note: 'Campaign resumed.' });
  await c.save();
  res.json({ success: true, campaign: await syncCampaign(c) });
});

// POST /api/campaigns/:id/sync-leads  -> push simulated leads into the user's CRM
export const syncLeads = asyncHandler(async (req, res) => {
  const c = await Campaign.findOne({ _id: req.params.id, user: req.user._id });
  if (!c) { res.status(404); throw new Error('Campaign not found'); }
  await syncCampaign(c);

  const available = Math.max(0, (c.metrics.leads || 0) - (c.leadsSynced || 0));
  const toCreate = Math.min(available, 25); // bounded per call
  if (toCreate <= 0) { res.json({ success: true, created: 0, message: 'No new leads to import yet.' }); return; }

  const source = c.channel === 'google-ads' ? 'google-ads' : c.channel;
  const stamp = new Date().toISOString().slice(0, 10);
  const docs = Array.from({ length: toCreate }, (_, i) => ({
    owner: req.user._id,
    name: `${CHANNEL_NAME[c.channel]} Lead ${(c.leadsSynced || 0) + i + 1}`,
    source,
    stage: 'new',
    notes: `From campaign "${c.name}" (${stamp}).`,
    tags: ['campaign', c.channel],
  }));
  await Lead.insertMany(docs);

  c.leadsSynced = (c.leadsSynced || 0) + toCreate;
  c.events.push({ type: 'leads-synced', note: `${toCreate} lead(s) imported to CRM.` });
  await c.save();
  res.json({ success: true, created: toCreate, totalSynced: c.leadsSynced });
});

// DELETE /api/campaigns/:id
export const deleteCampaign = asyncHandler(async (req, res) => {
  await Campaign.deleteOne({ _id: req.params.id, user: req.user._id });
  res.json({ success: true, message: 'Campaign deleted' });
});

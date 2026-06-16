import Site from '../models/Site.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateSiteCopy } from '../utils/ai.js';
import { buildSiteHTML } from '../utils/siteHtml.js';

const slugify = (s) =>
  String(s || 'site').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'site';

/** Build a unique slug from a base, avoiding collisions with other users' sites. */
async function uniqueSlug(base, userId) {
  let slug = slugify(base);
  const suffix = String(userId).slice(-4);
  let candidate = slug;
  for (let i = 0; i < 8; i++) {
    const clash = await Site.findOne({ slug: candidate, user: { $ne: userId } });
    if (!clash) return candidate;
    candidate = `${slug}-${suffix}${i || ''}`;
  }
  return `${slug}-${Date.now().toString(36)}`;
}

// GET /api/site  -> the signed-in user's site (or null)
export const getMySite = asyncHandler(async (req, res) => {
  const site = await Site.findOne({ user: req.user._id });
  res.json({ success: true, site });
});

// PUT /api/site  -> create or update (upsert) the user's single site
export const saveSite = asyncHandler(async (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.name.trim()) { res.status(400); throw new Error('Your website needs a business name.'); }

  let site = await Site.findOne({ user: req.user._id });
  const fields = {
    name: b.name.trim(), industry: b.industry || '', tagline: b.tagline || '',
    logo: b.logo || {}, theme: b.theme || {}, design: b.design || {},
    hero: b.hero || {}, about: b.about || '',
    stats: Array.isArray(b.stats) ? b.stats.slice(0, 4) : [],
    services: Array.isArray(b.services) ? b.services.slice(0, 6) : [],
    reviews: Array.isArray(b.reviews) ? b.reviews.slice(0, 6) : [],
    contact: b.contact || {}, socials: b.socials || {},
  };

  if (site) {
    Object.assign(site, fields);
  } else {
    site = new Site({ user: req.user._id, ...fields });
  }
  await site.save();
  res.json({ success: true, site });
});

// POST /api/site/preview  -> render the posted draft to HTML WITHOUT saving (live preview)
export const previewSite = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const draft = { ...b, name: (b.name && b.name.trim()) || req.user.company || req.user.name || 'My Business' };
  res.json({ success: true, html: buildSiteHTML(draft) });
});

// POST /api/site/generate  { business, industry, tone, services }  -> AI copy (not saved)
export const generateSite = asyncHandler(async (req, res) => {
  const copy = await generateSiteCopy({
    business: req.body.business || req.user.company || req.user.name,
    industry: req.body.industry,
    tone: req.body.tone,
    services: req.body.services,
    audience: req.body.audience,
    goal: req.body.goal,
  });
  res.json({ success: true, copy });
});

// POST /api/site/publish  -> render HTML, assign slug, go live
export const publishSite = asyncHandler(async (req, res) => {
  const site = await Site.findOne({ user: req.user._id });
  if (!site) { res.status(404); throw new Error('Create your website first, then publish.'); }

  if (!site.slug) site.slug = await uniqueSlug(req.body.slug || site.name, req.user._id);
  site.html = buildSiteHTML(site);
  site.status = 'published';
  site.publishedAt = new Date();
  await site.save();

  const base = (process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, '');
  res.json({ success: true, site, url: `${base}/site/${site.slug}` });
});

// POST /api/site/unpublish
export const unpublishSite = asyncHandler(async (req, res) => {
  const site = await Site.findOne({ user: req.user._id });
  if (!site) { res.status(404); throw new Error('No website found.'); }
  site.status = 'draft';
  await site.save();
  res.json({ success: true, site });
});

// GET /site/:slug  (PUBLIC, mounted outside /api) -> serves the rendered website
export const servePublicSite = asyncHandler(async (req, res) => {
  const site = await Site.findOne({ slug: req.params.slug, status: 'published' });
  if (!site || !site.html) {
    res.status(404).type('html').send('<!doctype html><meta charset="utf-8"><title>Not found</title><body style="font-family:sans-serif;text-align:center;padding:80px"><h1>404</h1><p>This site isn\'t published yet.</p></body>');
    return;
  }
  res.type('html').send(site.html);
});

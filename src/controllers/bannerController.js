import Banner from '../models/Banner.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateBanner } from '../utils/ai.js';
import { getPlan } from '../config/plans.js';
import { loadBrand, brandPromptLine } from '../utils/brand.js';

// Banner size presets (width x height in px).
const FORMATS = {
  square: { width: 1080, height: 1080, label: 'Square (Instagram/FB post)' },
  story: { width: 1080, height: 1920, label: 'Story / Reel (9:16)' },
  landscape: { width: 1200, height: 630, label: 'Landscape (FB/link)' },
  display: { width: 336, height: 280, label: 'Display ad (Google)' },
};

// POST /api/banners  { prompt, platform, format, count }  (Pro/Elite — gated by requireCapability)
export const createBanner = asyncHandler(async (req, res) => {
  const { prompt, platform = 'instagram', format = 'square' } = req.body;
  const count = Math.max(1, Math.min(4, Number(req.body.count) || 1));
  if (!prompt || !prompt.trim()) {
    res.status(400);
    throw new Error('Describe what the banner should promote');
  }
  const fmt = FORMATS[format] || FORMATS.square;

  const user = req.user;
  user.rollUsage();
  const limit = getPlan(user.plan)?.limits?.bannersPerMonth ?? 0;
  if (limit !== -1 && user.usage.banners + count > limit) {
    res.status(429);
    throw new Error(`That would exceed your monthly banner limit (${limit}). You've used ${user.usage.banners}. Upgrade for more.`);
  }

  // Generate `count` distinct concepts in parallel, on-brand.
  const brand = await loadBrand(user);
  const brandInfo = brandPromptLine(brand);
  const concepts = await Promise.all(
    Array.from({ length: count }, (_, i) => generateBanner({ prompt, platform, brand: brand.brand || user.company, variant: i, brandInfo }))
  );

  const docs = concepts.map((concept) => ({
    user: user._id, prompt, platform, format, width: fmt.width, height: fmt.height,
    headline: concept.headline, subheadline: concept.subheadline, cta: concept.cta,
    palette: concept.palette, style: concept.style, layout: concept.layout,
    caption: concept.caption || '', hashtags: Array.isArray(concept.hashtags) ? concept.hashtags : [],
  }));
  const banners = await Banner.insertMany(docs);

  user.usage.banners += count;
  await user.save();

  res.status(201).json({ success: true, banners, banner: banners[0] });
});

// GET /api/banners
export const listBanners = asyncHandler(async (req, res) => {
  const items = await Banner.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(60);
  res.json({ success: true, items });
});

// DELETE /api/banners/:id
export const deleteBanner = asyncHandler(async (req, res) => {
  await Banner.deleteOne({ _id: req.params.id, user: req.user._id });
  res.json({ success: true, message: 'Banner deleted' });
});

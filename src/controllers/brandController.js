import BrandKit from '../models/BrandKit.js';
import { asyncHandler } from '../utils/asyncHandler.js';

// GET /api/brand-kit
export const getBrandKit = asyncHandler(async (req, res) => {
  const kit = await BrandKit.findOne({ user: req.user._id });
  res.json({ success: true, brandKit: kit });
});

// PUT /api/brand-kit  (upsert)
export const saveBrandKit = asyncHandler(async (req, res) => {
  const b = req.body || {};
  // keep logo data URLs sane (avoid huge payloads)
  const logoUrl = typeof b.logoUrl === 'string' && b.logoUrl.length < 400000 ? b.logoUrl : '';
  const fields = {
    brandName: b.brandName || '',
    logoUrl,
    colors: { primary: b.colors?.primary || '#7C5CFF', accent: b.colors?.accent || '#FF6B4A' },
    voice: b.voice || '',
    keywords: Array.isArray(b.keywords) ? b.keywords.slice(0, 20) : [],
    audience: b.audience || '',
    about: b.about || '',
  };
  const kit = await BrandKit.findOneAndUpdate(
    { user: req.user._id },
    { $set: fields, $setOnInsert: { user: req.user._id } },
    { new: true, upsert: true, runValidators: true }
  );
  res.json({ success: true, brandKit: kit });
});

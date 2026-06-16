import { asyncHandler } from '../utils/asyncHandler.js';
import { metaInfo } from '../utils/meta.js';

// GET /api/social/status  -> is real Facebook/Instagram publishing connected?
export const socialStatus = asyncHandler(async (req, res) => {
  res.json({ success: true, meta: metaInfo() });
});

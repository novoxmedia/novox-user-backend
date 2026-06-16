import { asyncHandler } from '../utils/asyncHandler.js';
import { generateKeywordIdeas } from '../utils/ai.js';
import { planKeywords } from '../utils/googleAdsSim.js';

// POST /api/google-ads/keywords  { product, location, dailyBudget, seeds }
// Returns AI keyword ideas with estimated volume/CPC/competition + a budget forecast.
export const keywordPlanner = asyncHandler(async (req, res) => {
  const { product, location, dailyBudget = 500, seeds } = req.body;
  if ((!product || !product.trim()) && !(Array.isArray(seeds) && seeds.length)) {
    res.status(400);
    throw new Error('Tell us what you sell so we can suggest keywords.');
  }

  let keywords = Array.isArray(seeds) && seeds.length
    ? seeds
    : (await generateKeywordIdeas({ product, location })).keywords;

  keywords = [...new Set(keywords.map((k) => String(k).trim().toLowerCase()).filter(Boolean))].slice(0, 20);
  const { rows, forecast } = planKeywords(keywords, Number(dailyBudget) || 500);
  res.json({ success: true, keywords: rows, forecast });
});

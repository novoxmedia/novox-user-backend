/**
 * Google Ads keyword-planner simulation.
 *
 * Real search volume / CPC come from the Google Ads API (Keyword Planner), which
 * needs an approved Google Ads account + developer token. Until that's wired, we
 * derive realistic, deterministic estimates from the keyword text itself, so the
 * planner is useful for structuring campaigns. Pure (no Math.random).
 */

const round = (n) => Math.round(n);

function hashFrac(s) {
  let h = 2166136261;
  s = String(s || '');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
}

// Buyer-intent / commercial modifiers tend to cost more but convert better.
const HIGH_INTENT = ['buy', 'price', 'cost', 'best', 'top', 'deal', 'offer', 'near me', 'online', 'book', 'hire', 'quote'];

/** Estimate monthly searches, CPC (₹) and competition for one keyword. */
export function estimateKeyword(keyword) {
  const kw = String(keyword || '').trim().toLowerCase();
  const words = kw.split(/\s+/).filter(Boolean);
  const f = hashFrac(kw);

  // Shorter (head) terms get far more volume than long-tail.
  const lengthFactor = Math.max(0.12, 1.3 - words.length * 0.28);
  let volume = round((400 + f * 18000) * lengthFactor);
  volume = Math.max(20, Math.round(volume / 10) * 10);

  const intent = HIGH_INTENT.some((m) => kw.includes(m));
  const baseCpc = 6 + f * 40 + (intent ? 12 : 0); // ₹
  const cpc = Math.round(baseCpc * 100) / 100;

  const compScore = Math.min(1, (intent ? 0.55 : 0.3) + f * 0.5);
  const competition = compScore > 0.66 ? 'High' : compScore > 0.4 ? 'Medium' : 'Low';

  return { keyword: kw, monthlySearches: volume, cpc, competition, intent: intent ? 'commercial' : 'informational' };
}

/** Estimate a whole keyword list + a campaign-level forecast for a given daily budget. */
export function planKeywords(keywords = [], dailyBudget = 500) {
  const rows = keywords.map(estimateKeyword);
  const avgCpc = rows.length ? rows.reduce((a, r) => a + r.cpc, 0) / rows.length : 0;
  const monthlyBudget = dailyBudget * 30;
  const estClicks = avgCpc > 0 ? round(monthlyBudget / avgCpc) : 0;
  const totalVolume = rows.reduce((a, r) => a + r.monthlySearches, 0);
  // ~4–8% CTR on search, ~6–10% conversion.
  const estImpressions = round(estClicks / 0.06);
  const estConversions = round(estClicks * 0.08);
  const forecast = {
    avgCpc: Math.round(avgCpc * 100) / 100,
    monthlyBudget,
    estClicks,
    estImpressions,
    estConversions,
    totalSearchVolume: totalVolume,
    costPerConversion: estConversions > 0 ? Math.round((monthlyBudget / estConversions) * 100) / 100 : 0,
  };
  return { rows, forecast };
}

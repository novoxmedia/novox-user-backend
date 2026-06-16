import BrandKit from '../models/BrandKit.js';

/** Load a normalised brand context for a user (falls back to their profile). */
export async function loadBrand(user) {
  let bk = null;
  try { bk = await BrandKit.findOne({ user: user._id }); } catch { /* ignore */ }
  return {
    brand: bk?.brandName || user.company || user.name || '',
    voice: bk?.voice || '',
    keywords: Array.isArray(bk?.keywords) ? bk.keywords : [],
    audience: bk?.audience || '',
    about: bk?.about || '',
    colors: bk?.colors || null,
  };
}

/** A compact, promptable summary of the brand to inject into AI system prompts. */
export function brandPromptLine(b) {
  if (!b) return '';
  const bits = [];
  if (b.brand) bits.push(`Brand name: ${b.brand}`);
  if (b.about) bits.push(`About the brand: ${b.about}`);
  if (b.voice) bits.push(`Brand voice/tone (always match this): ${b.voice}`);
  if (b.audience) bits.push(`Target audience: ${b.audience}`);
  if (b.keywords?.length) bits.push(`Brand keywords to weave in naturally: ${b.keywords.join(', ')}`);
  return bits.join('\n');
}

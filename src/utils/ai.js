import Anthropic from '@anthropic-ai/sdk';
import { getPlan } from '../config/plans.js';

const MODEL = process.env.AI_MODEL || 'claude-opus-4-8';

let _client = null;
function client() {
  if (_client) return _client;
  if (!process.env.ANTHROPIC_API_KEY) return null;
  _client = new Anthropic(); // reads ANTHROPIC_API_KEY from env
  return _client;
}

export const isAIConfigured = () => !!process.env.ANTHROPIC_API_KEY;

function systemPrompt(user, brandInfo = '') {
  const plan = getPlan(user.plan);
  const planLine = plan
    ? `They are on the ${plan.name} plan, which includes: ${plan.features.join('; ')}.`
    : `They do not have an active plan yet — gently guide them to subscribe (Deluxe, Pro, or Elite) when relevant.`;

  const brandBlock = brandInfo ? `\n\nThe client's Brand Kit (always honour this):\n${brandInfo}\n` : '';

  return `You are "Nova", the friendly 24/7 AI assistant for NovoX Media, an AI Social Media Agency.
You help clients grow their brands across WhatsApp, Instagram, Facebook and Google Ads, and with
auto banner creation, scheduling, analytics and (on Elite) their own website.

You are talking to ${user.name}${user.company ? ` from ${user.company}` : ''}. ${planLine}${brandBlock}

How to respond:
- Be warm, human and encouraging — like a sharp marketing teammate, not a robot.
- Give practical, specific, actionable social-media-marketing advice (captions, hooks, hashtags,
  posting times, ad angles, content ideas, funnels).
- Keep replies concise and skimmable. Use short paragraphs or tight bullet lists. Avoid walls of text.
- When a request needs a feature their plan doesn't include, briefly mention the plan that unlocks it.
- Respond directly to the user. Do not narrate your reasoning or your process.`;
}

/** Demo-mode reply used when no ANTHROPIC_API_KEY is set, so the app still works. */
function demoReply(message) {
  const m = (message || '').toLowerCase();
  if (m.includes('caption') || m.includes('post'))
    return "Here are 3 caption angles you can try:\n\n1. Hook + value: \"Stop scrolling 🚀 — here's the 1 tip that doubled our reach this week.\"\n2. Story: \"We almost gave up on Reels… then this happened.\"\n3. Question: \"Which one are you? 👇 Tell us in the comments.\"\n\n(Tip: add the **ANTHROPIC_API_KEY** in user-backend/.env to get fully personalised, AI-written replies.)";
  if (m.includes('hashtag'))
    return "Mix 3 sizes of hashtags for the best reach:\n• Broad (1M+): #marketing #socialmedia\n• Niche (50k–500k): #smallbusinessgrowth #reelsstrategy\n• Branded/local: #yourbrand #yourcity\n\nUse 8–12 per post and rotate them.\n\n(Add an ANTHROPIC_API_KEY to unlock the full AI assistant.)";
  return "Hi! I'm Nova, your 24/7 social media assistant 🤖. I can help with captions, content ideas, hashtags, ad angles, posting schedules and more.\n\nThe app is running in demo mode right now — add an **ANTHROPIC_API_KEY** in `user-backend/.env` to switch on the full Claude-powered assistant.";
}

/**
 * Chat with the AI assistant.
 * @param {Object} p { user, history: [{role, content}], message }
 * @returns {Promise<string>} assistant reply text
 */
export async function chat({ user, history = [], message, brandInfo = '' }) {
  const c = client();
  if (!c) return demoReply(message);

  const messages = [
    ...history.slice(-16).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: message },
  ];

  const resp = await c.messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: systemPrompt(user, brandInfo),
    messages,
  });

  const text = resp.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
  return text || "Sorry, I couldn't generate a reply just now. Please try again.";
}

const BANNER_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    subheadline: { type: 'string' },
    cta: { type: 'string' },
    palette: { type: 'array', items: { type: 'string' } },
    style: { type: 'string' },
    layout: { type: 'string' },
    caption: { type: 'string' },
    hashtags: { type: 'array', items: { type: 'string' } },
  },
  required: ['headline', 'subheadline', 'cta', 'palette', 'style', 'layout', 'caption', 'hashtags'],
  additionalProperties: false,
};

const DEMO_PALETTES = [
  ['#0B1020', '#FF6B4A', '#16C79A', '#F4F5FB'],
  ['#1a0b2e', '#7C5CFF', '#F5A623', '#FFF7ED'],
  ['#06231b', '#16C79A', '#FFD166', '#ECFDF5'],
  ['#2b0a14', '#FF6B4A', '#7C5CFF', '#FFF1F2'],
];
const DEMO_HEADLINES = ['Grow Faster This Season 🚀', 'Big Savings, Big Smiles 🎉', "Don't Miss Out ✨", 'Your Best Deal Yet 🔥'];
const DEMO_CTAS = ['Shop Now', 'Grab the Deal', 'Order Today', 'Claim Offer'];

function demoBanner(prompt, platform, variant = 0) {
  const v = ((variant % DEMO_PALETTES.length) + DEMO_PALETTES.length) % DEMO_PALETTES.length;
  const offer = prompt ? prompt.slice(0, 80) : 'something special for you';
  return {
    headline: DEMO_HEADLINES[v],
    subheadline: prompt ? prompt.slice(0, 80) : 'Limited-time offer for your audience',
    cta: DEMO_CTAS[v],
    palette: DEMO_PALETTES[v],
    style: `Bold, modern ${platform} creative with strong contrast and a clear focal point.`,
    layout: 'Headline top-left, product/visual on the right, CTA button bottom-left.',
    caption: `${DEMO_HEADLINES[v]}\n\n${offer} — don't miss out! 🎉 Tap the link or DM us to grab yours today.`,
    hashtags: ['offer', 'sale', 'shopnow', 'trending', 'smallbusiness'],
  };
}

/**
 * Generate a ready-to-post social creative: a designed graphic (copy + palette)
 * AND a platform-appropriate caption with hashtags.
 * `variant` nudges the model toward a distinct angle/palette for batch generation.
 * @returns {Promise<Object>} banner fields incl. caption + hashtags
 */
export async function generateBanner({ prompt, platform = 'instagram', brand = '', variant = 0, brandInfo = '' }) {
  const c = client();
  if (!c) return demoBanner(prompt, platform, variant);

  const variantLine = variant > 0
    ? `\nThis is design variation #${variant + 1} — make it DISTINCTLY different from the others: a different angle, headline and colour palette.`
    : '';

  const capGuide = platform === 'whatsapp'
    ? 'a short WhatsApp broadcast message (2-3 lines, friendly, one clear CTA, no hashtags)'
    : platform === 'google-ads'
    ? 'a one-line ad description (no hashtags)'
    : `an engaging ${platform} caption (hook first line, scannable, emojis ok)`;

  const resp = await c.messages.create({
    model: MODEL,
    max_tokens: 800,
    system:
      'You are a senior social-media creative director. Given a brief, produce ONE high-converting post creative: ' +
      'punchy on-image copy (headline, subheadline, CTA), a concrete design direction with a 4-colour hex palette, ' +
      `AND a ready-to-publish ${capGuide} in "caption", plus 4-6 relevant "hashtags" (without the # sign; empty for whatsapp/google-ads).`,
    output_config: { format: { type: 'json_schema', schema: BANNER_SCHEMA } },
    messages: [
      {
        role: 'user',
        content: `Brand: ${brand || 'the client'}\nPlatform: ${platform}\nBrief: ${prompt}${variantLine}${brandInfo ? '\n\n' + brandInfo : ''}`,
      },
    ],
  });

  try {
    const text = resp.content.find((b) => b.type === 'text')?.text || '{}';
    const data = JSON.parse(text);
    const demo = demoBanner(prompt, platform, variant);
    if (!Array.isArray(data.palette)) data.palette = demo.palette;
    if (!data.caption) data.caption = demo.caption;
    if (!Array.isArray(data.hashtags)) data.hashtags = demo.hashtags;
    return data;
  } catch {
    return demoBanner(prompt, platform, variant);
  }
}

/* ------------------------------------------------------------------ *
 *  Campaign copy — WhatsApp broadcasts & Instagram/Facebook/Google ads
 * ------------------------------------------------------------------ */

const CAMPAIGN_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    body: { type: 'string' },
    cta: { type: 'string' },
    hashtags: { type: 'array', items: { type: 'string' } },
    variants: { type: 'array', items: { type: 'string' } },
    targetingTips: { type: 'array', items: { type: 'string' } },
  },
  required: ['headline', 'body', 'cta', 'hashtags', 'variants', 'targetingTips'],
  additionalProperties: false,
};

const CHANNEL_LABEL = {
  whatsapp: 'WhatsApp broadcast', instagram: 'Instagram ad',
  facebook: 'Facebook ad', meta: 'Meta (Facebook & Instagram) ad', 'google-ads': 'Google search ad',
};

function demoCampaignCopy({ channel, objective, product }) {
  const p = product || 'your offer';
  if (channel === 'whatsapp') {
    return {
      headline: `A quick update for you 💬`,
      body: `Hi {{name}}! 👋 ${p} is now live. Reply *YES* and our team will send you the details + a special launch price — only for our WhatsApp list. 🎉`,
      cta: 'Reply YES',
      hashtags: [],
      variants: [
        `Hey {{name}}! ✨ Don't miss ${p}. Tap below to claim your offer before it's gone.`,
        `{{name}}, your exclusive deal on ${p} is ready. Want me to reserve it for you? Reply *DEAL*.`,
      ],
      targetingTips: ['Send 10am–1pm or 6–9pm for best read rates', 'Keep it under 3 lines + one clear ask', 'Personalise with {{name}} to lift replies'],
    };
  }
  if (channel === 'google-ads') {
    return {
      headline: `${p} | Limited-Time Offer`,
      body: `Shop ${p} today. Fast delivery, trusted by thousands. Get the best price now — limited stock.`,
      cta: 'Get Offer',
      hashtags: [],
      variants: [`${p} — Official Site`, `Save Big on ${p} Today`, `${p} at Best Prices`],
      targetingTips: ['Add 4+ headlines & 2 descriptions for Responsive Search Ads', 'Bid on high-intent keywords for the "leads" objective', 'Add sitelink + call extensions'],
    };
  }
  // instagram / facebook
  return {
    headline: `Meet ${p} 🚀`,
    body: `Stop scrolling 👀 — ${p} is the upgrade your day was missing.\n\n✅ Made for you\n✅ Loved by our community\n✅ Limited launch price\n\nTap *${objective === 'messages' ? 'Send Message' : 'Learn More'}* to get started today!`,
    cta: objective === 'messages' ? 'Send Message' : objective === 'sales' ? 'Shop Now' : 'Learn More',
    hashtags: ['#smallbusiness', '#newlaunch', '#offer', '#trending', '#instadaily'],
    variants: [
      `The wait is over — ${p} is here. Swipe up before the launch price ends.`,
      `Real results, zero fuss. See why everyone's switching to ${p}.`,
    ],
    targetingTips: ['Lead with a 1-second hook in the first line', 'Use a bright, single-focus creative', 'Test 2–3 variants and scale the winner'],
  };
}

/**
 * Generate campaign copy (message/ad) for a channel.
 * @returns {Promise<Object>} { headline, body, cta, hashtags[], variants[], targetingTips[] }
 */
export async function generateCampaignCopy({ channel = 'instagram', objective = 'leads', product = '', brand = '', tone = '', audience = {}, brandInfo = '' }) {
  const c = client();
  if (!c) return demoCampaignCopy({ channel, objective, product });

  const audLine = [
    audience.locations?.length ? `Locations: ${audience.locations.join(', ')}` : '',
    audience.ageMin ? `Age ${audience.ageMin}-${audience.ageMax}` : '',
    audience.interests?.length ? `Interests: ${audience.interests.join(', ')}` : '',
  ].filter(Boolean).join(' · ');

  const guide = channel === 'whatsapp'
    ? 'Write a short WhatsApp broadcast message. Use a {{name}} personalisation token, 2-4 lines max, one clear call-to-action, friendly and human. WhatsApp supports *bold* and emojis. Leave hashtags empty.'
    : channel === 'google-ads'
    ? 'Write a Google Search ad. headline must be <=30 characters and punchy; body is a <=90 character description. Provide 3 alternative headlines in variants. Leave hashtags empty.'
    : `Write a high-converting ${CHANNEL_LABEL[channel]}. body is the primary text (hook in line 1, scannable, emojis ok). headline is the short bold headline. Provide 4-6 relevant hashtags and 2 alternative primary-text variants.`;

  try {
    const resp = await c.messages.create({
      model: MODEL,
      max_tokens: 800,
      system:
        'You are a senior performance marketer who writes ad and messaging copy that converts. ' +
        'Return ONE concept with strong, specific copy and 3 concrete targeting/creative tips. ' + guide,
      output_config: { format: { type: 'json_schema', schema: CAMPAIGN_SCHEMA } },
      messages: [
        {
          role: 'user',
          content: `Channel: ${CHANNEL_LABEL[channel]}\nObjective: ${objective}\nBrand: ${brand || 'the client'}\nProduct/offer: ${product || '(general promotion)'}\nTone: ${tone || 'friendly, confident'}\n${audLine ? 'Audience: ' + audLine : ''}${brandInfo ? '\n\n' + brandInfo : ''}`,
        },
      ],
    });
    const text = resp.content.find((b) => b.type === 'text')?.text || '{}';
    const data = JSON.parse(text);
    if (!Array.isArray(data.hashtags)) data.hashtags = [];
    if (!Array.isArray(data.variants)) data.variants = [];
    if (!Array.isArray(data.targetingTips)) data.targetingTips = [];
    return data;
  } catch {
    return demoCampaignCopy({ channel, objective, product });
  }
}

/** Generic JSON helper: runs Claude with a schema and returns the parsed object (or `fallback`). */
async function generateJSON({ system, user, schema, max_tokens = 1200, fallback }) {
  const c = client();
  if (!c) return typeof fallback === 'function' ? fallback() : fallback;
  try {
    const resp = await c.messages.create({
      model: MODEL,
      max_tokens,
      system,
      output_config: { format: { type: 'json_schema', schema } },
      messages: [{ role: 'user', content: user }],
    });
    const text = resp.content.find((b) => b.type === 'text')?.text || '{}';
    return JSON.parse(text);
  } catch {
    return typeof fallback === 'function' ? fallback() : fallback;
  }
}

/* ------------------------------ Website builder ------------------------------ */
/*
 * A real landing-page generator. Two ideas keep every site UNIQUE (not "same AI
 * template"):
 *   1. STYLE ARCHETYPES — six genuinely different visual systems (layout, fonts,
 *      shape language, light/dark). Industry picks the archetype.
 *   2. PER-BUSINESS VARIATION — a hash of the business name picks the palette and
 *      hero layout variant, so two cafes never look identical.
 * Nova (Claude) writes the copy + reviews and may refine the design; the deterministic
 * picker is both the suggestion to Nova AND the demo-mode fallback.
 */

export const HEADING_FONTS = ['Space Grotesk', 'Poppins', 'Sora', 'Manrope', 'Fraunces', 'Playfair Display', 'Cormorant Garamond', 'Outfit'];
export const BODY_FONTS = ['Inter', 'Work Sans', 'DM Sans', 'Nunito Sans', 'Mulish', 'Karla'];
export const SITE_STYLES = ['aurora', 'editorial', 'vibrant', 'luxe', 'warm', 'corporate'];
export const HERO_STYLES = ['split', 'centered', 'showcase'];

// Each archetype: fonts, the hero variants it allows, and whether it's dark.
const STYLE_PRESETS = {
  aurora:    { fonts: { heading: 'Space Grotesk', body: 'Inter' },       heros: ['split', 'centered'],     dark: false },
  editorial: { fonts: { heading: 'Fraunces', body: 'Inter' },            heros: ['showcase', 'split'],     dark: false },
  vibrant:   { fonts: { heading: 'Poppins', body: 'Work Sans' },         heros: ['centered', 'split'],     dark: false },
  luxe:      { fonts: { heading: 'Cormorant Garamond', body: 'Mulish' }, heros: ['showcase', 'centered'],  dark: true  },
  warm:      { fonts: { heading: 'Sora', body: 'Nunito Sans' },          heros: ['split', 'centered'],     dark: false },
  corporate: { fonts: { heading: 'Manrope', body: 'Inter' },             heros: ['split', 'showcase'],     dark: false },
};

// A few hand-tuned palettes per archetype (primary, accent, bg, surface, text, muted).
const PALETTES = {
  aurora: [
    { primary: '#6D5EF6', accent: '#22D3A8', bg: '#ffffff', surface: '#f5f6fc', text: '#0f1729', muted: '#5b6478' },
    { primary: '#2563EB', accent: '#06B6D4', bg: '#ffffff', surface: '#f3f7fd', text: '#0d1526', muted: '#566175' },
    { primary: '#7C3AED', accent: '#F472B6', bg: '#ffffff', surface: '#f7f5fd', text: '#16121f', muted: '#5f5870' },
  ],
  editorial: [
    { primary: '#23402f', accent: '#c2703d', bg: '#fbf9f4', surface: '#ffffff', text: '#1a1a17', muted: '#6b6358' },
    { primary: '#2d2a32', accent: '#b08968', bg: '#faf7f2', surface: '#ffffff', text: '#201d22', muted: '#6c655d' },
    { primary: '#3a2e2e', accent: '#c99a2e', bg: '#fbf8f3', surface: '#ffffff', text: '#241c1c', muted: '#6e6157' },
  ],
  vibrant: [
    { primary: '#FF5A3C', accent: '#FFC233', bg: '#ffffff', surface: '#fff6ee', text: '#1b1b1b', muted: '#5c5c5c' },
    { primary: '#16C79A', accent: '#FFB020', bg: '#ffffff', surface: '#eefbf6', text: '#13211c', muted: '#52615b' },
    { primary: '#FB5BA2', accent: '#6C5CE7', bg: '#ffffff', surface: '#fdf1f7', text: '#1f1620', muted: '#5e5460' },
  ],
  luxe: [
    { primary: '#D4AF37', accent: '#E8C66B', bg: '#0e0e10', surface: '#17171b', text: '#f5f3ee', muted: '#a39e95' },
    { primary: '#C0A062', accent: '#8a6d3b', bg: '#101012', surface: '#1a1a1f', text: '#f3efe7', muted: '#9c968b' },
    { primary: '#B76E79', accent: '#E0BFB8', bg: '#121013', surface: '#1c181d', text: '#f4eef0', muted: '#a09499' },
  ],
  warm: [
    { primary: '#E8714C', accent: '#F2B441', bg: '#fffdfb', surface: '#fdf1ec', text: '#2a2320', muted: '#6f655f' },
    { primary: '#D9656F', accent: '#F4A09C', bg: '#fffcfb', surface: '#fdeff0', text: '#2a2022', muted: '#6f6160' },
    { primary: '#5AA897', accent: '#F8C26B', bg: '#fcfefb', surface: '#edf7f3', text: '#1f2a26', muted: '#5e6a64' },
  ],
  corporate: [
    { primary: '#1F4E8C', accent: '#2BB3C0', bg: '#ffffff', surface: '#f3f7fb', text: '#0d1b2a', muted: '#5a6b7b' },
    { primary: '#11324D', accent: '#3B82F6', bg: '#ffffff', surface: '#f2f6fb', text: '#0c1a28', muted: '#566472' },
    { primary: '#0E7C66', accent: '#36B37E', bg: '#ffffff', surface: '#eff8f4', text: '#0c211b', muted: '#516860' },
  ],
};

const INDUSTRY_STYLE = [
  { match: /food|cafe|coffee|restaurant|bakery|kitchen|catering|dining/, style: 'warm' },
  { match: /salon|beauty|spa|makeup|cosmet|wellness|nail|hair/, style: 'warm' },
  { match: /health|clinic|dental|medical|doctor|pharma|hospital|care/, style: 'corporate' },
  { match: /tech|software|it|app|digital|saas|web|startup|ai|data/, style: 'aurora' },
  { match: /fitness|gym|yoga|sport|trainer|crossfit|dance/, style: 'vibrant' },
  { match: /real ?estate|property|construct|interior|architect|builder/, style: 'editorial' },
  { match: /law|legal|account|finance|consult|advisor|insurance|tax/, style: 'corporate' },
  { match: /fashion|cloth|jewel|boutique|apparel|luxury|watch|designer/, style: 'luxe' },
  { match: /education|school|coaching|academy|tutor|course|training/, style: 'aurora' },
  { match: /travel|tour|hotel|resort|trip|holiday/, style: 'vibrant' },
  { match: /event|wedding|photo|media|creative|studio|film|art/, style: 'editorial' },
];

function hashStr(s) {
  let h = 2166136261;
  const str = String(s || 'x').toLowerCase();
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function styleForIndustry(industry = '') {
  const i = String(industry).toLowerCase();
  return (INDUSTRY_STYLE.find((t) => t.match.test(i)) || { style: 'aurora' }).style;
}

/** Deterministic, UNIQUE design system for a given business — same input → same look,
 *  different businesses → different palette + hero variant. */
export function designForBusiness(business = '', industry = '') {
  const style = styleForIndustry(industry);
  const preset = STYLE_PRESETS[style];
  const pals = PALETTES[style];
  const h = hashStr(`${business}|${industry}`);
  const palette = pals[h % pals.length];
  const heroStyle = preset.heros[(h >>> 5) % preset.heros.length];
  return { style, heroStyle, palette, fontHeading: preset.fonts.heading, fontBody: preset.fonts.body, dark: preset.dark };
}

const SITE_SCHEMA = {
  type: 'object',
  properties: {
    design: {
      type: 'object',
      properties: {
        style: { type: 'string', enum: SITE_STYLES },
        heroStyle: { type: 'string', enum: HERO_STYLES },
        fontHeading: { type: 'string', enum: HEADING_FONTS },
        fontBody: { type: 'string', enum: BODY_FONTS },
        palette: {
          type: 'object',
          properties: {
            primary: { type: 'string' }, accent: { type: 'string' }, bg: { type: 'string' },
            surface: { type: 'string' }, text: { type: 'string' }, muted: { type: 'string' },
          },
          required: ['primary', 'accent', 'bg', 'surface', 'text', 'muted'],
          additionalProperties: false,
        },
      },
      required: ['style', 'heroStyle', 'fontHeading', 'fontBody', 'palette'],
      additionalProperties: false,
    },
    tagline: { type: 'string' },
    heroHeadline: { type: 'string' },
    heroSub: { type: 'string' },
    about: { type: 'string' },
    stats: { type: 'array', items: { type: 'object', properties: { value: { type: 'string' }, label: { type: 'string' } }, required: ['value', 'label'], additionalProperties: false } },
    services: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, desc: { type: 'string' }, icon: { type: 'string' } }, required: ['title', 'desc', 'icon'], additionalProperties: false } },
    reviews: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, role: { type: 'string' }, quote: { type: 'string' }, rating: { type: 'number' } }, required: ['name', 'role', 'quote', 'rating'], additionalProperties: false } },
    cta: { type: 'string' },
  },
  required: ['design', 'tagline', 'heroHeadline', 'heroSub', 'about', 'stats', 'services', 'reviews', 'cta'],
  additionalProperties: false,
};

const TITLE = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);

function demoSiteCopy({ business, industry }) {
  const b = business || 'Your Business';
  const ind = industry || 'premium service';
  const design = designForBusiness(business, industry);
  // Pick service/review flavour deterministically so different businesses read differently.
  const POOLS = {
    icons: ['⭐', '✨', '🎯', '💎', '🚀', '🛠️', '💬', '📈', '🤝', '🏆'],
    names: ['Priya S.', 'Rahul M.', 'Aisha K.', 'Vikram P.', 'Neha R.', 'Arjun T.', 'Sara D.', 'Karan J.'],
  };
  const h = hashStr(`${b}|${ind}`);
  const pick = (arr, n) => arr[(h + n) % arr.length];
  return {
    design,
    tagline: `${TITLE(ind)} you can trust`,
    heroHeadline: `${b}`,
    heroSub: `Premium ${ind} delivered with quality, care and speed — loved by hundreds of happy customers across the city. Book today and feel the difference.`,
    about: `At ${b}, ${ind} isn't just what we do — it's what we love. Our experienced team blends craft with genuine care to deliver results you'll be proud of, on time and on budget. From your first hello to the final handover, we make every step simple, transparent and stress-free.`,
    stats: [
      { value: '500+', label: 'Happy customers' },
      { value: '4.9★', label: 'Average rating' },
      { value: '8 yrs', label: 'Of experience' },
    ],
    services: [
      { title: 'Premium Quality', desc: 'Top-tier work delivered on time, every single time.', icon: pick(POOLS.icons, 0) },
      { title: 'Clear, Fair Pricing', desc: 'Transparent rates with absolutely no hidden costs.', icon: pick(POOLS.icons, 1) },
      { title: 'Friendly Support', desc: 'Real people, ready to help whenever you need us.', icon: pick(POOLS.icons, 2) },
      { title: 'Trusted & Reliable', desc: 'A track record customers happily recommend.', icon: pick(POOLS.icons, 3) },
    ],
    reviews: [
      { name: pick(POOLS.names, 0), role: 'Verified customer', quote: `Honestly the best ${ind} experience I've had. Professional, friendly and worth every rupee.`, rating: 5 },
      { name: pick(POOLS.names, 3), role: 'Regular client', quote: `${b} went above and beyond. Quick to respond and the results speak for themselves.`, rating: 5 },
      { name: pick(POOLS.names, 5), role: 'Happy customer', quote: 'Highly recommend to anyone nearby. Smooth from start to finish — I keep coming back.', rating: 5 },
    ],
    cta: 'Get a Free Quote',
  };
}

export function generateSiteCopy({ business, industry, tone, services, audience, goal }) {
  const suggested = designForBusiness(business, industry);
  // Stage 1 (the "prompt"): a rich, business-specific brief + a unique design direction.
  const brief = [
    `Business name: ${business || 'a small business'}`,
    `Industry / type: ${industry || 'general services'}`,
    audience ? `Target customers: ${audience}` : '',
    `Brand tone: ${tone || 'professional, friendly, trustworthy'}`,
    services ? `Services they offer: ${services}` : 'Services: invent the 4 most relevant for this industry',
    goal ? `Primary goal of the site: ${goal}` : 'Primary goal: get more enquiries / customers',
  ].filter(Boolean).join('\n');

  // Stage 2 (the "execution"): Nova designs + writes the whole page in one structured call.
  return generateJSON({
    system:
      'You are an award-winning brand and web designer plus a conversion copywriter. From the brief, design a COMPLETE, realistic small-business landing page that feels hand-crafted — NOT a generic AI template. ' +
      'Make this business look distinct: choose a design.style archetype that fits the industry, a heroStyle, a heading + body Google font pairing, and a 6-colour palette (primary, accent, bg, surface, text, muted) with strong contrast and a clear mood. ' +
      'Light archetypes use a light bg + dark text; the "luxe" archetype is dark (dark bg, light text). ' +
      'Write warm, specific, benefit-led copy with zero clichés and zero lorem. Provide EXACTLY: 3 punchy stats (value + label), 4 services (title, short desc, one fitting emoji icon), and 3 short realistic customer reviews (name, role, 1-2 sentence quote, rating 5). Keep the hero headline short and human.',
    user: `${brief}\n\nA strong starting direction for THIS business (refine it, don't just copy):\n- style: ${suggested.style}, heroStyle: ${suggested.heroStyle}\n- fonts: ${suggested.fontHeading} / ${suggested.fontBody}\n- palette: primary ${suggested.palette.primary}, accent ${suggested.palette.accent}, bg ${suggested.palette.bg}, surface ${suggested.palette.surface}, text ${suggested.palette.text}, muted ${suggested.palette.muted}\nMake the final result genuinely tailored to "${business || 'this business'}".`,
    schema: SITE_SCHEMA,
    max_tokens: 1900,
    fallback: () => demoSiteCopy({ business, industry }),
  });
}

/* --------------------------- Auto content plan --------------------------- */

const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    posts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          platform: { type: 'string', enum: ['instagram', 'facebook', 'whatsapp'] },
          content: { type: 'string' },
          hashtags: { type: 'array', items: { type: 'string' } },
          idea: { type: 'string' },
        },
        required: ['platform', 'content', 'hashtags', 'idea'],
        additionalProperties: false,
      },
    },
  },
  required: ['posts'],
  additionalProperties: false,
};

function demoContentPlan({ count = 5, platforms = ['instagram', 'facebook'], brand }) {
  const ideas = [
    ['Tip Tuesday', `💡 Quick tip from ${brand || 'us'}: small consistent steps beat big rare ones. What's one thing you'll improve this week?`],
    ['Behind the scenes', `👀 A peek behind the scenes at ${brand || 'our team'}. This is where the magic happens!`],
    ['Customer love', `❤️ "Best decision we made!" — another happy customer. Thank you for trusting ${brand || 'us'}.`],
    ['Offer', `🎉 Limited-time offer! Don't miss out — DM us to grab yours today.`],
    ['Question', `🤔 We want to know: what would you love to see more of from us? Comment below 👇`],
    ['Motivation', `🚀 Monday motivation: your goals are closer than you think. Let's make it happen!`],
    ['How-to', `📝 How-to: 3 simple steps to get started. Save this post for later!`],
  ];
  return {
    posts: Array.from({ length: count }, (_, i) => {
      const [idea, content] = ideas[i % ideas.length];
      return { platform: platforms[i % platforms.length], content, hashtags: ['#smallbusiness', '#growth', '#tips'], idea };
    }),
  };
}

export function generateContentPlan({ count = 5, platforms = ['instagram', 'facebook'], goal, brand, topic, brandInfo = '' }) {
  return generateJSON({
    system: `You are a social media manager. Create a content plan of exactly ${count} ready-to-post captions across these platforms: ${platforms.join(', ')}. Vary the post types (tips, story, offer, question, social proof). Each caption should be complete, on-brand and engaging with emojis.`,
    user: `Brand: ${brand || 'a small business'}\nGoal: ${goal || 'grow engagement & reach'}\nTopic/notes: ${topic || '(general)'}\nNumber of posts: ${count}${brandInfo ? '\n\n' + brandInfo : ''}`,
    schema: PLAN_SCHEMA,
    fallback: () => demoContentPlan({ count, platforms, brand }),
  });
}

/* --------------------------- Google Ads keywords --------------------------- */

const KEYWORD_SCHEMA = {
  type: 'object',
  properties: { keywords: { type: 'array', items: { type: 'string' } } },
  required: ['keywords'],
  additionalProperties: false,
};

function demoKeywords({ product }) {
  const p = (product || 'service').toLowerCase().split(/\s+/).slice(0, 3).join(' ');
  return {
    keywords: [
      `${p}`, `best ${p}`, `${p} near me`, `${p} online`, `buy ${p}`,
      `${p} price`, `affordable ${p}`, `${p} services`, `top ${p}`, `${p} offers`,
      `${p} company`, `${p} deals`,
    ],
  };
}

export function generateKeywordIdeas({ product, location }) {
  return generateJSON({
    system: 'You are a Google Ads specialist. Generate 12 high-intent search keywords a customer would type to find this business. Mix short and long-tail, include local and buyer-intent terms. Lowercase, no punctuation.',
    user: `Product/service: ${product || 'general'}\nLocation: ${location || 'India'}`,
    schema: KEYWORD_SCHEMA,
    max_tokens: 500,
    fallback: () => demoKeywords({ product }),
  });
}

/* ----------------------------- Analytics insights ----------------------------- */

const INSIGHTS_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    insights: { type: 'array', items: { type: 'string' } },
    actions: { type: 'array', items: { type: 'string' } },
  },
  required: ['headline', 'insights', 'actions'],
  additionalProperties: false,
};

function demoInsights(stats = {}) {
  return {
    headline: "Here's how your marketing is doing 📊",
    insights: [
      `You reached about ${Number(stats.reach || 0).toLocaleString('en-IN')} people and earned ${Number(stats.engagement || 0).toLocaleString('en-IN')} engagements.`,
      `${stats.topChannel ? `${stats.topChannel} is your strongest channel right now.` : 'Instagram and WhatsApp usually drive the most engagement for small businesses.'}`,
      `You captured ${Number(stats.leads || 0).toLocaleString('en-IN')} leads — keep the momentum with consistent posting.`,
    ],
    actions: [
      'Post at least 4–5 times a week at peak times (11am & 7pm).',
      'Turn your best-performing post into an ad to scale reach.',
      'Reply to every comment/DM within an hour to boost trust.',
    ],
  };
}

export function generateInsights({ stats, brandInfo = '' }) {
  return generateJSON({
    system: 'You are a marketing analyst. Given a small business\'s social/ad stats, write a short, encouraging performance summary: a one-line headline, 3 concrete insights about what the numbers mean, and 3 specific next actions. Be specific and motivating, not generic.',
    user: `Stats (last period): ${JSON.stringify(stats)}${brandInfo ? '\n\n' + brandInfo : ''}`,
    schema: INSIGHTS_SCHEMA,
    max_tokens: 700,
    fallback: () => demoInsights(stats),
  });
}

/* ----------------------------- Content repurpose ----------------------------- */

const REPURPOSE_SCHEMA = {
  type: 'object',
  properties: {
    posts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          platform: { type: 'string' },
          content: { type: 'string' },
          hashtags: { type: 'array', items: { type: 'string' } },
        },
        required: ['platform', 'content', 'hashtags'],
        additionalProperties: false,
      },
    },
  },
  required: ['posts'],
  additionalProperties: false,
};

function demoRepurpose({ idea, platforms = ['instagram', 'facebook', 'whatsapp'] }) {
  const base = idea || 'our latest update';
  const fmt = {
    instagram: `✨ ${base}\n\nDouble-tap if you agree! 👇`,
    facebook: `${base} — here's why it matters for you. Learn more below. 👇`,
    whatsapp: `Hi! 👋 Quick update: ${base}. Reply *YES* to know more.`,
    'google-ads': `${base} — Shop now. Limited time.`,
  };
  return { posts: platforms.map((p) => ({ platform: p, content: fmt[p] || base, hashtags: p === 'whatsapp' || p === 'google-ads' ? [] : ['offer', 'trending', 'smallbusiness'] })) };
}

export function generateRepurpose({ idea, platforms = ['instagram', 'facebook', 'whatsapp'], brandInfo = '' }) {
  return generateJSON({
    system: `You are a social media expert. Take ONE idea and rewrite it as a native, ready-to-post caption for EACH of these platforms: ${platforms.join(', ')}. Adapt tone & length to each platform (Instagram: hooky + hashtags; Facebook: a bit longer; WhatsApp: short broadcast with a CTA, no hashtags; Google ad: punchy, no hashtags). Keep the same core message.`,
    user: `Idea: ${idea}\nPlatforms: ${platforms.join(', ')}${brandInfo ? '\n\n' + brandInfo : ''}`,
    schema: REPURPOSE_SCHEMA,
    max_tokens: 900,
    fallback: () => demoRepurpose({ idea, platforms }),
  });
}

/* ----------------------------- WhatsApp auto-replies ----------------------------- */

const AUTOREPLY_SCHEMA = {
  type: 'object',
  properties: {
    rules: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          keywords: { type: 'array', items: { type: 'string' } },
          response: { type: 'string' },
        },
        required: ['name', 'keywords', 'response'],
        additionalProperties: false,
      },
    },
  },
  required: ['rules'],
  additionalProperties: false,
};

function demoAutoReplies({ business }) {
  const b = business || 'our business';
  return {
    rules: [
      { name: 'Pricing', keywords: ['price', 'cost', 'rate', 'charges'], response: `Thanks for your interest! 💰 Our pricing depends on your needs — tell us what you're looking for and we'll share the best quote for ${b}.` },
      { name: 'Hours', keywords: ['open', 'timing', 'hours', 'time'], response: `We're open Mon–Sat, 10am–8pm. 🕒 How can we help you today?` },
      { name: 'Location', keywords: ['location', 'address', 'where'], response: `📍 We'd love to see you! Reply with your area and we'll share the nearest location & directions.` },
      { name: 'Booking', keywords: ['book', 'appointment', 'order', 'buy'], response: `Awesome! 🎉 To book with ${b}, just share your name, preferred date/time, and we'll confirm right away.` },
    ],
  };
}

export function generateAutoReplies({ business, faqs, brandInfo = '' }) {
  return generateJSON({
    system: 'You are a WhatsApp automation expert. Create 4–6 helpful auto-reply rules for a small business. Each rule has a short name, 3–5 trigger keywords (lowercase), and a friendly, on-brand response (with an emoji and a clear next step). Cover common topics: pricing, hours, location, booking/order, and a greeting.',
    user: `Business: ${business || 'a small business'}\nFAQs/notes: ${faqs || '(none)'}${brandInfo ? '\n\n' + brandInfo : ''}`,
    schema: AUTOREPLY_SCHEMA,
    max_tokens: 900,
    fallback: () => demoAutoReplies({ business }),
  });
}

/**
 * Subscription plans — keep identical to admin-backend/src/config/plans.js
 */
export const PLAN_TIERS = ['deluxe', 'pro', 'elite'];

export const PLANS = {
  deluxe: {
    key: 'deluxe', name: 'Deluxe', tagline: 'Everything you need to get social-ready.',
    priceMonthly: 2999, priceYearly: 29990, color: '#16C79A', order: 1,
    limits: { socialAccountsPerPlatform: 1, scheduledPostsPerMonth: 30, aiMessagesPerMonth: 300, bannersPerMonth: 0, teamMembers: 1 },
    capabilities: { whatsappMarketing: true, instagramMarketing: true, facebookMarketing: true, googleAds: false, autoBanner: false, autoPosting: 'limited', websiteBuilder: false, aiAssistant: 'standard', analytics: 'basic', whiteLabel: false, apiAccess: false },
    features: ['WhatsApp marketing campaigns', 'Instagram & Facebook posting', 'Up to 30 scheduled posts / month', '24/7 AI assistant (standard)', 'Basic analytics dashboard', '1 account per platform'],
  },
  pro: {
    key: 'pro', name: 'Pro', tagline: 'Scale your reach with automation + ads.',
    priceMonthly: 5999, priceYearly: 59990, color: '#FF6B4A', order: 2, popular: true,
    limits: { socialAccountsPerPlatform: 3, scheduledPostsPerMonth: 200, aiMessagesPerMonth: 2000, bannersPerMonth: 100, teamMembers: 3 },
    capabilities: { whatsappMarketing: true, instagramMarketing: true, facebookMarketing: true, googleAds: true, autoBanner: true, autoPosting: true, websiteBuilder: false, aiAssistant: 'priority', analytics: 'advanced', whiteLabel: false, apiAccess: false },
    features: ['Everything in Deluxe', 'Google Ads management', 'AI auto banner creation', 'Full auto-scheduling & posting', 'Priority 24/7 AI assistant', 'Advanced analytics', '3 accounts per platform'],
  },
  elite: {
    key: 'elite', name: 'Elite', tagline: 'Your own brand, your own website, full power.',
    priceMonthly: 11999, priceYearly: 119990, color: '#7C5CFF', order: 3,
    limits: { socialAccountsPerPlatform: -1, scheduledPostsPerMonth: -1, aiMessagesPerMonth: -1, bannersPerMonth: -1, teamMembers: 10 },
    capabilities: { whatsappMarketing: true, instagramMarketing: true, facebookMarketing: true, googleAds: true, autoBanner: true, autoPosting: true, websiteBuilder: true, aiAssistant: 'dedicated', analytics: 'advanced', whiteLabel: true, apiAccess: true },
    features: ['Everything in Pro', 'Build your own website', 'White-label branding', 'Unlimited posts, banners & accounts', 'Dedicated 24/7 AI bot', 'API access', 'Up to 10 team members'],
  },
};

export const getPlan = (tier) => PLANS[tier] || null;
export const planList = () => Object.values(PLANS).sort((a, b) => a.order - b.order);
export function hasCapability(tier, capability) {
  const plan = getPlan(tier);
  if (!plan) return false;
  const v = plan.capabilities[capability];
  return v !== undefined && v !== false;
}

import { Router } from 'express';
import { protect, requireCapability } from '../middleware/auth.js';

import { register, login, me, updateProfile } from '../controllers/authController.js';
import { listPlans, paymentConfig, createPlanOrder, verifyPlanPayment, razorpayWebhook, subscribe, mySubscription, cancelSubscription } from '../controllers/planController.js';
import { listServices } from '../controllers/serviceController.js';
import { aiStatus, listConversations, getConversation, deleteConversation, sendMessage } from '../controllers/aiController.js';
import { createBanner, listBanners, deleteBanner } from '../controllers/bannerController.js';
import { listPosts, createPost, publishPost, updatePost, deletePost, autoPlan, autoSchedule } from '../controllers/postController.js';
import { getFeed, repurpose } from '../controllers/contentController.js';
import { getMySite, saveSite, generateSite, previewSite, publishSite, unpublishSite } from '../controllers/siteController.js';
import { keywordPlanner } from '../controllers/googleAdsController.js';
import { getBrandKit, saveBrandKit } from '../controllers/brandController.js';
import { getAnalytics, getInsights } from '../controllers/analyticsController.js';
import { listRules, createRule, updateRule, deleteRule, suggestRules, simulateReply } from '../controllers/autoReplyController.js';
import { verifyWebhook, receiveWebhook, status as waStatus, sendTest as waSendTest, getLog as waGetLog } from '../controllers/whatsappController.js';
import { socialStatus } from '../controllers/socialController.js';
import { getOverview } from '../controllers/dashboardController.js';
import { listLeads, createLead, updateLead, deleteLead } from '../controllers/leadController.js';
import { listCampaigns, getCampaign, estimateCampaign, draftCopy, createCampaign, launchCampaign, pauseCampaign, resumeCampaign, syncLeads, deleteCampaign } from '../controllers/campaignController.js';

const router = Router();

// --- Auth ---
router.post('/auth/register', register);
router.post('/auth/login', login);
router.get('/auth/me', protect, me);
router.patch('/auth/profile', protect, updateProfile);

// --- Razorpay webhook (PUBLIC — Razorpay calls this, no auth; signature-verified) ---
router.post('/webhook/razorpay', razorpayWebhook);

// --- Plans / subscriptions ---
router.get('/plans', listPlans); // public (for pricing page)
router.get('/plans/payment-config', protect, paymentConfig);
router.post('/plans/order', protect, createPlanOrder);
router.post('/plans/verify', protect, verifyPlanPayment);
router.post('/plans/subscribe', protect, subscribe); // demo (no payment) fallback
router.get('/plans/me', protect, mySubscription);
router.post('/plans/cancel', protect, cancelSubscription);

// --- Services ---
router.get('/services', protect, listServices);

// --- Dashboard ---
router.get('/dashboard', protect, getOverview);

// --- AI assistant (24/7 bot) ---
router.get('/ai/status', protect, aiStatus);
router.get('/ai/conversations', protect, listConversations);
router.get('/ai/conversations/:id', protect, getConversation);
router.delete('/ai/conversations/:id', protect, deleteConversation);
router.post('/ai/chat', protect, sendMessage);

// --- Banners (auto banner creation — Pro/Elite) ---
router.get('/banners', protect, listBanners);
router.post('/banners', protect, requireCapability('autoBanner'), createBanner);
router.delete('/banners/:id', protect, deleteBanner);

// --- Posts (scheduling) ---
router.get('/posts', protect, listPosts);
router.post('/posts', protect, createPost);
router.post('/posts/auto-plan', protect, requireCapability('autoPosting'), autoPlan);
router.post('/posts/auto-schedule', protect, requireCapability('autoPosting'), autoSchedule);
router.post('/posts/:id/publish', protect, publishPost);
router.patch('/posts/:id', protect, updatePost);
router.delete('/posts/:id', protect, deletePost);

// --- Social publishing status (real Facebook/Instagram connection) ---
router.get('/social/status', protect, socialStatus);

// --- Content hub (unified feed: posts + campaigns) ---
router.get('/content', protect, getFeed);
router.post('/content/repurpose', protect, repurpose);

// --- Brand Kit (powers all AI) ---
router.get('/brand-kit', protect, getBrandKit);
router.put('/brand-kit', protect, saveBrandKit);

// --- Analytics & Reports ---
router.get('/analytics', protect, getAnalytics);
router.post('/analytics/insights', protect, getInsights);

// --- WhatsApp Cloud API: webhook (PUBLIC — Meta calls these, no auth) ---
router.get('/webhook/whatsapp', verifyWebhook);
router.post('/webhook/whatsapp', receiveWebhook);

// --- WhatsApp connection (status / test send / live log) ---
router.get('/whatsapp/status', protect, requireCapability('whatsappMarketing'), waStatus);
router.post('/whatsapp/test', protect, requireCapability('whatsappMarketing'), waSendTest);
router.get('/whatsapp/log', protect, requireCapability('whatsappMarketing'), waGetLog);

// --- WhatsApp Auto-Reply Bot (Deluxe+, WhatsApp capability) ---
router.get('/autoreply', protect, requireCapability('whatsappMarketing'), listRules);
router.post('/autoreply', protect, requireCapability('whatsappMarketing'), createRule);
router.post('/autoreply/suggest', protect, requireCapability('whatsappMarketing'), suggestRules);
router.post('/autoreply/simulate', protect, requireCapability('whatsappMarketing'), simulateReply);
router.patch('/autoreply/:id', protect, requireCapability('whatsappMarketing'), updateRule);
router.delete('/autoreply/:id', protect, requireCapability('whatsappMarketing'), deleteRule);

// --- Google Ads management (Pro+) ---
router.post('/google-ads/keywords', protect, requireCapability('googleAds'), keywordPlanner);

// --- Website Builder (Elite) ---
router.get('/site', protect, requireCapability('websiteBuilder'), getMySite);
router.put('/site', protect, requireCapability('websiteBuilder'), saveSite);
router.post('/site/generate', protect, requireCapability('websiteBuilder'), generateSite);
router.post('/site/preview', protect, requireCapability('websiteBuilder'), previewSite);
router.post('/site/publish', protect, requireCapability('websiteBuilder'), publishSite);
router.post('/site/unpublish', protect, requireCapability('websiteBuilder'), unpublishSite);

// --- Leads (client's own CRM) ---
router.get('/leads', protect, listLeads);
router.post('/leads', protect, createLead);
router.patch('/leads/:id', protect, updateLead);
router.delete('/leads/:id', protect, deleteLead);

// --- Campaigns (WhatsApp broadcasts + Instagram/Facebook/Google ads) ---
// Channel-level capability is enforced inside the controller (depends on body.channel).
router.get('/campaigns', protect, listCampaigns);
router.post('/campaigns/estimate', protect, estimateCampaign);
router.post('/campaigns/draft-copy', protect, draftCopy);
router.post('/campaigns', protect, createCampaign);
router.get('/campaigns/:id', protect, getCampaign);
router.post('/campaigns/:id/launch', protect, launchCampaign);
router.post('/campaigns/:id/pause', protect, pauseCampaign);
router.post('/campaigns/:id/resume', protect, resumeCampaign);
router.post('/campaigns/:id/sync-leads', protect, syncLeads);
router.delete('/campaigns/:id', protect, deleteCampaign);

export default router;

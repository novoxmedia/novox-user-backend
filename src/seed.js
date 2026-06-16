import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import Service from './models/Service.js';

/**
 * Seeds the shared service catalogue so user-backend works standalone.
 * (admin-backend's seed also creates these — running either is fine.)
 */
const SERVICES = [
  { key: 'whatsapp-marketing', name: 'WhatsApp Marketing', category: 'social', icon: '💬', minTier: 'deluxe', capability: 'whatsappMarketing', order: 1, description: 'Broadcasts, drip campaigns and chatbot flows on WhatsApp.' },
  { key: 'instagram-marketing', name: 'Instagram Marketing', category: 'social', icon: '📸', minTier: 'deluxe', capability: 'instagramMarketing', order: 2, description: 'Content, reels and growth on Instagram.' },
  { key: 'facebook-marketing', name: 'Facebook Marketing', category: 'social', icon: '👍', minTier: 'deluxe', capability: 'facebookMarketing', order: 3, description: 'Pages, posts and community management on Facebook.' },
  { key: 'google-ads', name: 'Google Ads', category: 'ads', icon: '🔍', minTier: 'pro', capability: 'googleAds', order: 4, description: 'Search & display ad campaigns that convert.' },
  { key: 'auto-banner', name: 'AI Auto Banner Creation', category: 'creative', icon: '🎨', minTier: 'pro', capability: 'autoBanner', order: 5, description: 'Generate on-brand banners automatically with AI.' },
  { key: 'auto-posting', name: 'Auto Scheduling & Posting', category: 'automation', icon: '🗓️', minTier: 'pro', capability: 'autoPosting', order: 6, description: 'Plan once, auto-publish everywhere.' },
  { key: 'website-builder', name: 'Website Builder', category: 'web', icon: '🌐', minTier: 'elite', capability: 'websiteBuilder', order: 7, description: 'Build and launch your own premium website.' },
  { key: 'ai-assistant', name: '24/7 AI Assistant', category: 'ai', icon: '🤖', minTier: 'deluxe', capability: 'aiAssistant', order: 8, description: 'A human-like AI bot that helps you around the clock.' },
];

async function run() {
  await connectDB();
  for (const s of SERVICES) await Service.updateOne({ key: s.key }, { $set: s }, { upsert: true });
  console.log(`[seed] ${SERVICES.length} services upserted`);
  await mongoose.connection.close();
  process.exit(0);
}

run().catch((e) => { console.error('[seed] Failed:', e); process.exit(1); });

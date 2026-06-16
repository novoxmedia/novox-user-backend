import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    type: { type: String, default: 'note' }, // created | launched | paused | resumed | completed | leads-synced | note
    note: { type: String, default: '' },
  },
  { _id: false }
);

const campaignSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },

    // WhatsApp is a broadcast; the rest are ad campaigns. 'meta' = Facebook + Instagram (Ads Manager).
    channel: { type: String, enum: ['whatsapp', 'instagram', 'facebook', 'google-ads', 'meta'], required: true },
    format: { type: String, enum: ['broadcast', 'ad'], default: 'ad' },
    placements: { type: [String], default: [] }, // e.g. facebook_feed, instagram_feed, stories, reels
    objective: { type: String, enum: ['awareness', 'traffic', 'engagement', 'leads', 'messages', 'sales'], default: 'leads' },
    status: { type: String, enum: ['draft', 'scheduled', 'running', 'paused', 'completed'], default: 'draft' },

    audience: {
      locations: { type: [String], default: [] },
      ageMin: { type: Number, default: 18 },
      ageMax: { type: Number, default: 55 },
      gender: { type: String, enum: ['all', 'male', 'female'], default: 'all' },
      interests: { type: [String], default: [] },
      size: { type: Number, default: 0 }, // estimated reachable audience (ads)
      recipientCount: { type: Number, default: 0 }, // WhatsApp recipients
      sourceList: { type: String, enum: ['leads', 'custom'], default: 'leads' },
    },

    creative: {
      headline: { type: String, default: '' },
      body: { type: String, default: '' },
      cta: { type: String, default: '' },
      hashtags: { type: [String], default: [] },
      mediaUrl: { type: String, default: '' },
      variants: { type: [String], default: [] },
    },

    budget: {
      total: { type: Number, default: 0 }, // rupees, for ads
      daily: { type: Number, default: 0 },
      perMessage: { type: Number, default: 0 }, // ₹ per WhatsApp message
      currency: { type: String, default: 'INR' },
    },

    schedule: {
      startAt: { type: Date, default: null },
      endAt: { type: Date, default: null },
    },

    // Final projected totals at 100% completion (set when launched).
    projection: {
      sent: { type: Number, default: 0 },
      delivered: { type: Number, default: 0 },
      read: { type: Number, default: 0 },
      replies: { type: Number, default: 0 },
      reach: { type: Number, default: 0 },
      impressions: { type: Number, default: 0 },
      clicks: { type: Number, default: 0 },
      leads: { type: Number, default: 0 },
      spend: { type: Number, default: 0 },
    },

    // Live snapshot (recomputed against elapsed time on each fetch).
    metrics: {
      sent: { type: Number, default: 0 },
      delivered: { type: Number, default: 0 },
      read: { type: Number, default: 0 },
      replies: { type: Number, default: 0 },
      reach: { type: Number, default: 0 },
      impressions: { type: Number, default: 0 },
      clicks: { type: Number, default: 0 },
      leads: { type: Number, default: 0 },
      spend: { type: Number, default: 0 },
    },

    // WhatsApp broadcast: real send via an approved template (Meta), when connected.
    templateName: { type: String, default: '' },
    templateLang: { type: String, default: 'en' },
    realSend: { type: Boolean, default: false }, // true once a live WhatsApp send happened

    leadsSynced: { type: Number, default: 0 }, // how many simulated leads were pushed to the CRM
    launchedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    events: { type: [eventSchema], default: [] },
  },
  { timestamps: true }
);

const Campaign = mongoose.model('Campaign', campaignSchema);
export default Campaign;

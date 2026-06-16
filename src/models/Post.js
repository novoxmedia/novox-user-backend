import mongoose from 'mongoose';

const postSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    platform: { type: String, enum: ['instagram', 'facebook', 'whatsapp', 'google-ads'], required: true },
    content: { type: String, required: true },
    mediaUrl: { type: String, default: '' },
    scheduledFor: { type: Date, default: null },
    publishedAt: { type: Date, default: null },
    status: { type: String, enum: ['draft', 'scheduled', 'published'], default: 'scheduled' },

    // How a published post actually went out:
    //   'simulated' - saved locally, metrics simulated (no Meta keys / no public image)
    //   'live'      - really posted to Facebook/Instagram via the Graph API
    publishMode: { type: String, enum: ['simulated', 'live'], default: 'simulated' },
    externalId: { type: String, default: '' },   // Meta post/media id
    externalUrl: { type: String, default: '' },  // permalink to the live post
    publishError: { type: String, default: '' },  // why a real publish fell back to simulation

    // Final projected engagement at maturity (locked in when published).
    projection: {
      views: { type: Number, default: 0 },
      likes: { type: Number, default: 0 },
      comments: { type: Number, default: 0 },
      shares: { type: Number, default: 0 },
      reach: { type: Number, default: 0 },
      clicks: { type: Number, default: 0 },
    },
    // Live engagement snapshot (recomputed from time-since-publish on each fetch).
    metrics: {
      views: { type: Number, default: 0 },
      likes: { type: Number, default: 0 },
      comments: { type: Number, default: 0 },
      shares: { type: Number, default: 0 },
      reach: { type: Number, default: 0 },
      clicks: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

const Post = mongoose.model('Post', postSchema);
export default Post;

import mongoose from 'mongoose';

/** An AI-generated banner concept (copy + design direction). */
const bannerSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    prompt: { type: String, required: true },
    platform: { type: String, enum: ['instagram', 'facebook', 'whatsapp', 'google-ads', 'generic'], default: 'instagram' },
    format: { type: String, default: 'square' }, // square | story | landscape | display
    width: { type: Number, default: 1080 },
    height: { type: Number, default: 1080 },
    headline: { type: String, default: '' },
    subheadline: { type: String, default: '' },
    cta: { type: String, default: '' },
    palette: [{ type: String }], // hex colors
    style: { type: String, default: '' }, // design direction
    layout: { type: String, default: '' },
    caption: { type: String, default: '' }, // ready-to-post caption for the platform
    hashtags: [{ type: String }],
  },
  { timestamps: true }
);

const Banner = mongoose.model('Banner', bannerSchema);
export default Banner;

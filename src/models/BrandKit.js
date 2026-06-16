import mongoose from 'mongoose';

/** One brand kit per user — feeds every AI feature so output stays on-brand. */
const brandKitSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    brandName: { type: String, default: '' },
    logoUrl: { type: String, default: '' }, // small data URL
    colors: {
      primary: { type: String, default: '#7C5CFF' },
      accent: { type: String, default: '#FF6B4A' },
    },
    voice: { type: String, default: '' },     // tone, e.g. "friendly, witty, premium"
    keywords: { type: [String], default: [] }, // phrases to weave in
    audience: { type: String, default: '' },   // target customers
    about: { type: String, default: '' },      // short description of the business
  },
  { timestamps: true }
);

const BrandKit = mongoose.model('BrandKit', brandKitSchema);
export default BrandKit;

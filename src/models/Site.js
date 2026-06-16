import mongoose from 'mongoose';

const serviceItem = new mongoose.Schema(
  { title: { type: String, default: '' }, desc: { type: String, default: '' }, icon: { type: String, default: '⭐' } },
  { _id: false }
);
const reviewItem = new mongoose.Schema(
  { name: { type: String, default: '' }, role: { type: String, default: '' }, quote: { type: String, default: '' }, rating: { type: Number, default: 5 } },
  { _id: false }
);
const statItem = new mongoose.Schema(
  { value: { type: String, default: '' }, label: { type: String, default: '' } },
  { _id: false }
);

const siteSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    industry: { type: String, default: '' },
    slug: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    status: { type: String, enum: ['draft', 'published'], default: 'draft' },

    // Brand mark: an image URL OR a short text/monogram (falls back to the name's initials).
    logo: {
      text: { type: String, default: '' },
      image: { type: String, default: '' },
    },

    // Full design system chosen per-business (keeps every site visually distinct).
    theme: {
      primary: { type: String, default: '#6D5EF6' },
      accent: { type: String, default: '#22D3A8' },
      bg: { type: String, default: '#ffffff' },
      surface: { type: String, default: '#f5f6fc' },
      text: { type: String, default: '#0f1729' },
      muted: { type: String, default: '#5b6478' },
      // legacy field kept for back-compat with older saved sites
      layout: { type: String, default: 'modern' },
    },
    design: {
      style: { type: String, default: 'aurora' },          // aurora|editorial|vibrant|luxe|warm|corporate
      heroStyle: { type: String, default: 'split' },        // split|centered|showcase
      fontHeading: { type: String, default: 'Space Grotesk' },
      fontBody: { type: String, default: 'Inter' },
    },

    tagline: { type: String, default: '' },
    hero: {
      headline: { type: String, default: '' },
      subheadline: { type: String, default: '' },
      ctaText: { type: String, default: 'Get in Touch' },
      ctaLink: { type: String, default: '' },
      imageUrl: { type: String, default: '' }, // optional real hero image (else an animated visual)
    },
    about: { type: String, default: '' },
    stats: { type: [statItem], default: [] },
    services: { type: [serviceItem], default: [] },
    reviews: { type: [reviewItem], default: [] },
    contact: {
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
      whatsapp: { type: String, default: '' },
      address: { type: String, default: '' },
    },
    socials: {
      instagram: { type: String, default: '' },
      facebook: { type: String, default: '' },
      linkedin: { type: String, default: '' },
      youtube: { type: String, default: '' },
    },

    html: { type: String, default: '' }, // rendered snapshot (set on publish)
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const Site = mongoose.model('Site', siteSchema);
export default Site;

import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    category: { type: String, enum: ['social', 'ads', 'creative', 'web', 'automation', 'ai'], default: 'social' },
    description: { type: String, default: '' },
    icon: { type: String, default: '' },
    minTier: { type: String, enum: ['deluxe', 'pro', 'elite'], default: 'deluxe' },
    capability: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const Service = mongoose.model('Service', serviceSchema);
export default Service;

import mongoose from 'mongoose';

const leadSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    name: { type: String, required: true },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    source: { type: String, enum: ['whatsapp', 'instagram', 'facebook', 'google-ads', 'website', 'manual', 'other'], default: 'manual' },
    stage: { type: String, enum: ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost'], default: 'new' },
    value: { type: Number, default: 0 },
    notes: { type: String, default: '' },
    tags: [{ type: String }],
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    lastContactedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const Lead = mongoose.model('Lead', leadSchema);
export default Lead;

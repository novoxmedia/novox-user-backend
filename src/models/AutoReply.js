import mongoose from 'mongoose';

/** A WhatsApp auto-reply rule: when an incoming message matches a keyword, send `response`. */
const autoReplySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    keywords: { type: [String], default: [] }, // lowercase triggers
    matchType: { type: String, enum: ['contains', 'exact', 'starts'], default: 'contains' },
    response: { type: String, required: true },
    active: { type: Boolean, default: true },
    isFallback: { type: Boolean, default: false }, // used when nothing else matches
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const AutoReply = mongoose.model('AutoReply', autoReplySchema);
export default AutoReply;

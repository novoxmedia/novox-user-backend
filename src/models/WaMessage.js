import mongoose from 'mongoose';

/** A live WhatsApp message (inbound from a customer, or our outbound auto-reply/broadcast). */
const waMessageSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    direction: { type: String, enum: ['in', 'out'], required: true },
    contact: { type: String, default: '' },     // the customer's phone number
    name: { type: String, default: '' },         // customer profile name (inbound)
    text: { type: String, default: '' },
    rule: { type: String, default: '' },          // which auto-reply rule matched (outbound)
    kind: { type: String, enum: ['auto-reply', 'broadcast', 'manual'], default: 'auto-reply' },
    status: { type: String, default: 'sent' },    // sent | failed | received
  },
  { timestamps: true }
);

const WaMessage = mongoose.model('WaMessage', waMessageSchema);
export default WaMessage;

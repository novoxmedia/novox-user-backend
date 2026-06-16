import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tier: { type: String, enum: ['deluxe', 'pro', 'elite'], required: true },
    billingCycle: { type: String, enum: ['monthly', 'yearly'], default: 'monthly' },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: ['trialing', 'active', 'past_due', 'cancelled'], default: 'active' },
    startedAt: { type: Date, default: Date.now },
    renewsAt: { type: Date },
    cancelledAt: { type: Date, default: null },
    paymentRef: { type: String, default: '' },
  },
  { timestamps: true }
);

const Subscription = mongoose.model('Subscription', subscriptionSchema);
export default Subscription;

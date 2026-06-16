import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const usageSchema = new mongoose.Schema(
  {
    periodStart: { type: Date, default: Date.now },
    aiMessages: { type: Number, default: 0 },
    scheduledPosts: { type: Number, default: 0 },
    banners: { type: Number, default: 0 },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    password: { type: String, required: true, minlength: 6, select: false },
    role: { type: String, enum: ['user', 'admin', 'agent'], default: 'user' },
    company: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    avatar: { type: String, default: '' },

    plan: { type: String, enum: ['none', 'deluxe', 'pro', 'elite'], default: 'none' },
    planStatus: { type: String, enum: ['inactive', 'trialing', 'active', 'past_due', 'cancelled'], default: 'inactive' },
    planRenewsAt: { type: Date, default: null },

    usage: { type: usageSchema, default: () => ({}) },

    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Reset monthly usage counters if the period rolled over (30 days).
userSchema.methods.rollUsage = function () {
  const start = this.usage?.periodStart ? new Date(this.usage.periodStart) : null;
  if (!start || Date.now() - start.getTime() > 30 * 86400000) {
    this.usage = { periodStart: new Date(), aiMessages: 0, scheduledPosts: 0, banners: 0 };
  }
};

userSchema.methods.matchPassword = function (entered) {
  return bcrypt.compare(entered, this.password);
};

const User = mongoose.model('User', userSchema);
export default User;

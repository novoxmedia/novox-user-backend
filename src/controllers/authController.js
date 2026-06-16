import User from '../models/User.js';
import { signToken } from '../utils/jwt.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const publicUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  company: u.company,
  phone: u.phone,
  avatar: u.avatar,
  plan: u.plan,
  planStatus: u.planStatus,
  planRenewsAt: u.planRenewsAt,
  usage: u.usage,
  createdAt: u.createdAt,
});

// POST /api/auth/register
export const register = asyncHandler(async (req, res) => {
  const { name, email, password, company } = req.body;
  if (!name || !email || !password) {
    res.status(400);
    throw new Error('Name, email and password are required');
  }
  if (password.length < 6) {
    res.status(400);
    throw new Error('Password must be at least 6 characters');
  }

  const exists = await User.findOne({ email: email.toLowerCase() });
  if (exists) {
    res.status(409);
    throw new Error('An account with that email already exists');
  }

  const user = await User.create({ name, email, password, company: company || '', role: 'user' });
  const token = signToken({ id: user._id, role: user.role });
  res.status(201).json({ success: true, token, user: publicUser(user) });
});

// POST /api/auth/login
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(400);
    throw new Error('Email and password are required');
  }
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user || !(await user.matchPassword(password))) {
    res.status(401);
    throw new Error('Invalid email or password');
  }
  if (!user.isActive) {
    res.status(403);
    throw new Error('Your account has been disabled. Please contact support.');
  }
  user.lastLoginAt = new Date();
  await user.save();

  const token = signToken({ id: user._id, role: user.role });
  res.json({ success: true, token, user: publicUser(user) });
});

// GET /api/auth/me
export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
});

// PATCH /api/auth/profile
export const updateProfile = asyncHandler(async (req, res) => {
  const allowed = ['name', 'company', 'phone'];
  for (const k of allowed) if (k in req.body) req.user[k] = req.body[k];
  await req.user.save();
  res.json({ success: true, user: publicUser(req.user) });
});

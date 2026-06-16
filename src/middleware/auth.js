import { verifyToken } from '../utils/jwt.js';
import User from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { hasCapability } from '../config/plans.js';

export const protect = asyncHandler(async (req, res, next) => {
  let token;
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) token = header.split(' ')[1];

  if (!token) {
    res.status(401);
    throw new Error('Not authorized: no token provided');
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch {
    res.status(401);
    throw new Error('Not authorized: invalid or expired token');
  }

  const user = await User.findById(decoded.id);
  if (!user || !user.isActive) {
    res.status(401);
    throw new Error('Not authorized: account not found or disabled');
  }
  req.user = user;
  next();
});

/** Require an active paid plan that includes a capability (e.g. 'autoBanner'). */
export const requireCapability = (capability) => (req, res, next) => {
  const { user } = req;
  if (!user || user.plan === 'none' || user.planStatus !== 'active') {
    res.status(403);
    return next(new Error('This feature requires an active subscription.'));
  }
  if (!hasCapability(user.plan, capability)) {
    res.status(403);
    return next(new Error(`Your ${user.plan} plan does not include this feature. Upgrade to unlock it.`));
  }
  next();
};

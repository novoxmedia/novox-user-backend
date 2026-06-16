import Subscription from '../models/Subscription.js';
import User from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { planList, getPlan } from '../config/plans.js';
import {
  isRazorpayConfigured, createOrder, verifySignature, ensureCaptured,
  isWebhookConfigured, verifyWebhookSignature, fetchOrder,
} from '../utils/razorpay.js';

const priceFor = (plan, cycle) => (cycle === 'yearly' ? plan.priceYearly : plan.priceMonthly);

// ₹1 test mode: when BILLING_TEST_MODE=true, charge a tiny flat amount for ANY
// plan so you can verify the real payment flow. The chosen plan still activates.
const isTestMode = () => process.env.BILLING_TEST_MODE === 'true';
const testAmount = () => Math.max(1, Number(process.env.BILLING_TEST_AMOUNT) || 1);
const chargeAmountFor = (plan, cycle) => (isTestMode() ? testAmount() : priceFor(plan, cycle));

/**
 * Activate (or switch) a user's plan and record the subscription.
 *
 * Idempotent on `paymentRef`: both the in-browser /verify call AND the Razorpay
 * webhook can fire for the same payment — whichever lands first wins, the second
 * is a no-op so the user is never double-charged-into two subscriptions.
 */
async function activatePlan(user, tier, billingCycle, paymentRef, amountOverride) {
  if (paymentRef && paymentRef !== 'demo') {
    const existing = await Subscription.findOne({ user: user._id, paymentRef });
    if (existing) return existing; // already activated by the other path
  }

  const plan = getPlan(tier);
  const amount = amountOverride ?? priceFor(plan, billingCycle);
  const renewsAt = new Date(Date.now() + (billingCycle === 'yearly' ? 365 : 30) * 86400000);

  await Subscription.updateMany(
    { user: user._id, status: 'active' },
    { status: 'cancelled', cancelledAt: new Date() }
  );

  const sub = await Subscription.create({
    user: user._id, tier, billingCycle, amount, status: 'active', renewsAt, paymentRef,
  });

  user.plan = tier;
  user.planStatus = 'active';
  user.planRenewsAt = renewsAt;
  await user.save();

  return sub;
}

// GET /api/plans  (public)
export const listPlans = asyncHandler(async (req, res) => {
  res.json({ success: true, plans: planList() });
});

// GET /api/plans/payment-config  -> tells the frontend whether to use Razorpay + test mode
export const paymentConfig = asyncHandler(async (req, res) => {
  const live = (process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_live_');
  res.json({
    success: true,
    razorpay: isRazorpayConfigured(),
    keyId: process.env.RAZORPAY_KEY_ID || null,
    live,
    testMode: isTestMode(),
    testAmount: testAmount(),
    webhook: isWebhookConfigured(),
    // True once real keys are in AND ₹1 test mode is off — i.e. ready to charge real prices.
    liveReady: isRazorpayConfigured() && live && !isTestMode(),
  });
});

// POST /api/plans/order  { tier, billingCycle }
// Creates a Razorpay order (or signals demo mode if keys aren't set).
export const createPlanOrder = asyncHandler(async (req, res) => {
  const { tier, billingCycle = 'monthly' } = req.body;
  const plan = getPlan(tier);
  if (!plan) { res.status(400); throw new Error('Invalid plan tier'); }

  const amount = chargeAmountFor(plan, billingCycle); // ₹1 in test mode

  if (!isRazorpayConfigured()) {
    return res.json({ success: true, demo: true, amount, test: isTestMode() });
  }

  const order = await createOrder({
    amount,
    receipt: `asma_${req.user._id}_${Date.now()}`.slice(0, 40),
    notes: { userId: String(req.user._id), tier, billingCycle, test: String(isTestMode()) },
  });
  res.json({
    success: true, demo: false, test: isTestMode(),
    orderId: order.id, amount: order.amount, currency: order.currency,
    planAmount: priceFor(plan, billingCycle),
    keyId: process.env.RAZORPAY_KEY_ID,
    name: req.user.name, email: req.user.email,
  });
});

// POST /api/plans/verify  { tier, billingCycle, razorpay_order_id, razorpay_payment_id, razorpay_signature }
export const verifyPlanPayment = asyncHandler(async (req, res) => {
  const { tier, billingCycle = 'monthly', razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  const plan = getPlan(tier);
  if (!plan) { res.status(400); throw new Error('Invalid plan tier'); }

  // 1. The signature proves the response really came from Razorpay (not forged).
  const valid = verifySignature({ orderId: razorpay_order_id, paymentId: razorpay_payment_id, signature: razorpay_signature });
  if (!valid) { res.status(400); throw new Error('Payment verification failed. Your card was not charged.'); }

  // 2. Confirm the money was actually captured (taken) — not just authorized.
  const cap = await ensureCaptured(razorpay_payment_id);
  if (!cap.ok) {
    res.status(400);
    throw new Error(`Payment was not completed (status: ${cap.status || cap.reason}). Plan not activated.`);
  }

  const sub = await activatePlan(req.user, tier, billingCycle, razorpay_payment_id, chargeAmountFor(plan, billingCycle));
  res.status(201).json({
    success: true,
    subscription: sub,
    payment: { amount: cap.amount / 100, fee: (cap.fee || 0) / 100, method: cap.method, status: cap.status },
    plan: { tier, planStatus: 'active', planRenewsAt: req.user.planRenewsAt },
  });
});

// POST /api/webhook/razorpay  (PUBLIC — Razorpay calls this server-to-server)
// Reliability net: activates the plan even if the buyer closed the tab before the
// in-browser /verify ran. Idempotent with /verify via the shared payment id.
export const razorpayWebhook = asyncHandler(async (req, res) => {
  // 1. Authenticate the call: HMAC of the RAW body must match the header.
  const signature = req.headers['x-razorpay-signature'];
  if (!verifyWebhookSignature(req.rawBody, signature)) {
    return res.status(400).json({ success: false, error: 'invalid signature' });
  }

  const event = req.body?.event;
  const payment = req.body?.payload?.payment?.entity || null;
  const orderEntity = req.body?.payload?.order?.entity || null;

  // 2. Act only on a real, completed payment.
  if (event === 'payment.captured' || event === 'order.paid') {
    // The userId/tier/cycle we stamped onto the order's `notes` at creation time.
    let notes = orderEntity?.notes || payment?.notes || null;
    const orderId = payment?.order_id || orderEntity?.id;
    if ((!notes || !notes.userId) && orderId) {
      const ord = await fetchOrder(orderId);
      notes = ord?.notes || notes;
    }
    const userId = notes?.userId;
    const tier = notes?.tier;
    const billingCycle = notes?.billingCycle || 'monthly';

    if (userId && tier && getPlan(tier)) {
      const user = await User.findById(userId);
      if (user) {
        const amount = payment ? payment.amount / 100 : undefined;
        await activatePlan(user, tier, billingCycle, payment?.id || orderId, amount);
      }
    }
  }

  // 3. Always ack fast (2xx) so Razorpay doesn't keep retrying.
  res.json({ success: true });
});

// POST /api/plans/subscribe  { tier, billingCycle }  (DEMO path — no real payment)
export const subscribe = asyncHandler(async (req, res) => {
  const { tier, billingCycle = 'monthly' } = req.body;
  const plan = getPlan(tier);
  if (!plan) { res.status(400); throw new Error('Invalid plan tier'); }

  const sub = await activatePlan(req.user, tier, billingCycle, 'demo');
  res.status(201).json({ success: true, subscription: sub, plan: { tier, planStatus: 'active', planRenewsAt: req.user.planRenewsAt } });
});

// GET /api/plans/me
export const mySubscription = asyncHandler(async (req, res) => {
  const subs = await Subscription.find({ user: req.user._id }).sort({ createdAt: -1 });
  const current = subs.find((s) => s.status === 'active') || null;
  res.json({ success: true, current, history: subs });
});

// POST /api/plans/cancel
export const cancelSubscription = asyncHandler(async (req, res) => {
  await Subscription.updateMany(
    { user: req.user._id, status: 'active' },
    { status: 'cancelled', cancelledAt: new Date() }
  );
  req.user.plan = 'none';
  req.user.planStatus = 'cancelled';
  req.user.planRenewsAt = null;
  await req.user.save();
  res.json({ success: true, message: 'Subscription cancelled' });
});

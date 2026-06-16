import 'dotenv/config';
import { isRazorpayConfigured, createOrder } from '../src/utils/razorpay.js';

console.log('Razorpay configured?', isRazorpayConfigured());
console.log('Key id:', (process.env.RAZORPAY_KEY_ID || '(none)').slice(0, 12) + '…');
const amt = Math.max(1, Number(process.env.BILLING_TEST_AMOUNT) || 1);
console.log('Test mode?', process.env.BILLING_TEST_MODE === 'true', `| charge ₹${amt}`);
console.log('Creating a ₹' + amt + ' order…\n');

try {
  const order = await createOrder({ amount: amt, receipt: 'rzpcheck_' + Date.now() });
  if (!order) console.log('→ No keys set: billing runs in demo mode (instant activation).');
  else console.log('✅ SUCCESS — order:', order.id, '| amount(paise):', order.amount, '| currency:', order.currency, '| status:', order.status);
} catch (e) {
  console.log('❌ FAILED:', e.statusCode || '', e.error?.description || e.message);
  if (e.statusCode === 401) console.log('→ Your Razorpay key id/secret are wrong.');
}
process.exit(0);

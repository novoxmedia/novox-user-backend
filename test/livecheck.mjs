// Hits the LIVE running server on :5000 (real Atlas DB) as a throwaway user,
// then deletes that user. Diagnoses whether /posts and /campaigns work end-to-end.
import 'dotenv/config';
import mongoose from 'mongoose';

const BASE = 'http://localhost:5000/api';
const email = `livecheck_${Date.now()}@test.com`;
let token;

async function req(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null; try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

try {
  let r = await req('POST', '/auth/register', { name: 'Live Check', email, password: 'secret123' });
  console.log('register:', r.status, r.data?.user?.plan);
  token = r.data?.token;

  r = await req('GET', '/posts');
  console.log('GET /posts (no plan):', r.status, JSON.stringify(r.data).slice(0, 120));

  r = await req('GET', '/campaigns');
  console.log('GET /campaigns (no plan):', r.status, JSON.stringify(r.data).slice(0, 120));

  r = await req('POST', '/plans/subscribe', { tier: 'pro', billingCycle: 'monthly' });
  console.log('subscribe pro:', r.status, r.data?.plan?.planStatus);

  r = await req('GET', '/posts');
  console.log('GET /posts (pro):', r.status, 'items=', r.data?.items?.length);

  r = await req('GET', '/campaigns');
  console.log('GET /campaigns (pro):', r.status, 'items=', r.data?.items?.length);

  r = await req('POST', '/campaigns/estimate', { channel: 'instagram', objective: 'leads', audience: { locations: ['Mumbai'], ageMin: 18, ageMax: 45 }, budget: { total: 5000 } });
  console.log('POST /campaigns/estimate:', r.status, 'audience=', r.data?.audienceSize, 'impr=', r.data?.projection?.impressions);

  r = await req('POST', '/campaigns/draft-copy', { channel: 'instagram', objective: 'leads', product: 'test offer' });
  console.log('POST /campaigns/draft-copy:', r.status, 'hasBody=', !!r.data?.copy?.body);
} catch (e) {
  console.error('LIVE CHECK ERROR:', e.message);
}

// cleanup the throwaway user + their data
try {
  await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB || 'asma' });
  const db = mongoose.connection.db;
  const u = await db.collection('users').findOne({ email });
  if (u) {
    await db.collection('users').deleteOne({ _id: u._id });
    await db.collection('subscriptions').deleteMany({ user: u._id });
    await db.collection('campaigns').deleteMany({ user: u._id });
    console.log('cleanup: removed throwaway user', email);
  }
  await mongoose.connection.close();
} catch (e) { console.error('cleanup error:', e.message); }
process.exit(0);

/**
 * End-to-end smoke test for user-backend using an in-memory MongoDB.
 * Spawns the real server against a throwaway DB and exercises the full client flow.
 * Run: node test/e2e.mjs   (from user-backend/)
 */
import { MongoMemoryServer } from 'mongodb-memory-server';
import { spawn } from 'node:child_process';

const PORT = 5055;
const BASE = `http://localhost:${PORT}/api`;
let pass = 0,
  fail = 0;

function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  \x1b[32m✓\x1b[0m ${name}`); }
  else { fail++; console.log(`  \x1b[31m✗ ${name}\x1b[0m ${extra}`); }
}

async function req(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

async function waitForHealth(tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`http://localhost:${PORT}/api/health`);
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

(async () => {
  console.log('Starting in-memory MongoDB…');
  const mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri();

  console.log('Spawning user-backend…');
  const server = spawn('node', ['server.js'], {
    env: { ...process.env, MONGO_URI: uri, MONGO_DB: 'asma_test', PORT: String(PORT), JWT_SECRET: 'test_secret', NODE_ENV: 'test', ANTHROPIC_API_KEY: '', WHATSAPP_VERIFY_TOKEN: 'verif_test', RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '', RAZORPAY_WEBHOOK_SECRET: '', META_PAGE_ID: '', META_PAGE_ACCESS_TOKEN: '', META_IG_USER_ID: '' },
    stdio: 'ignore',
  });

  const cleanup = async () => { server.kill(); await mongo.stop(); };

  try {
    if (!(await waitForHealth())) { console.log('Server did not start'); await cleanup(); process.exit(1); }

    const email = `e2e_${Date.now()}@test.com`;

    console.log('\nAuth');
    let r = await req('POST', '/auth/register', { body: { name: 'E2E User', email, password: 'secret123', company: 'Test Co' } });
    ok('register returns token', r.status === 201 && !!r.data?.token, JSON.stringify(r.data));
    const token = r.data?.token;
    ok('new user has no plan', r.data?.user?.plan === 'none');

    r = await req('POST', '/auth/login', { body: { email, password: 'secret123' } });
    ok('login works', r.status === 200 && !!r.data?.token);

    r = await req('POST', '/auth/login', { body: { email, password: 'wrong' } });
    ok('wrong password rejected (401)', r.status === 401);

    r = await req('GET', '/auth/me', { token });
    ok('me returns user', r.status === 200 && r.data?.user?.email === email);

    console.log('\nPlans / subscribe');
    r = await req('GET', '/plans');
    ok('plans list (3 tiers)', r.status === 200 && r.data?.plans?.length === 3);

    r = await req('GET', '/plans/payment-config', { token });
    ok('payment-config endpoint', r.status === 200 && 'razorpay' in (r.data || {}), JSON.stringify(r.data));

    r = await req('POST', '/plans/subscribe', { token, body: { tier: 'pro', billingCycle: 'monthly' } });
    ok('subscribe to pro (demo)', r.status === 201 && r.data?.plan?.planStatus === 'active', JSON.stringify(r.data));

    r = await req('GET', '/plans/me', { token });
    ok('current subscription is pro', r.status === 200 && r.data?.current?.tier === 'pro');

    console.log('\nGated features');
    r = await req('GET', '/services', { token });
    ok('services list', r.status === 200 && Array.isArray(r.data?.items));

    r = await req('GET', '/dashboard', { token });
    ok('dashboard overview', r.status === 200 && r.data?.overview?.plan === 'pro');

    console.log('\nAI assistant (demo mode)');
    r = await req('POST', '/ai/chat', { token, body: { message: 'Give me a caption idea' } });
    ok('ai chat replies', r.status === 200 && typeof r.data?.reply === 'string' && r.data.reply.length > 0);
    const convoId = r.data?.conversationId;
    r = await req('POST', '/ai/chat', { token, body: { message: 'and a hashtag', conversationId: convoId } });
    ok('ai chat continues conversation', r.status === 200 && r.data?.conversationId === convoId);
    r = await req('GET', '/ai/conversations', { token });
    ok('conversation saved', r.status === 200 && r.data?.items?.length >= 1);

    console.log('\nBanners (Pro feature)');
    r = await req('POST', '/banners', { token, body: { prompt: 'Weekend 40% off sale', platform: 'instagram', format: 'story', count: 3 } });
    ok('banner batch generated (3 variations)', r.status === 201 && r.data?.banners?.length === 3 && !!r.data?.banner?.headline, JSON.stringify(r.data?.banners?.length));
    ok('banner has format dimensions', r.data?.banners?.[0]?.width === 1080 && r.data?.banners?.[0]?.height === 1920);
    ok('banner includes a ready post caption', !!r.data?.banners?.[0]?.caption);

    console.log('\nPosts + Leads');
    r = await req('POST', '/posts', { token, body: { platform: 'instagram', content: 'Hello world', scheduledFor: new Date(Date.now() + 86400000).toISOString() } });
    ok('post scheduled', r.status === 201 && r.data?.post?.status === 'scheduled');

    r = await req('POST', '/posts', { token, body: { platform: 'instagram', content: 'Published now!', publishNow: true } });
    ok('post publish-now has engagement', r.status === 201 && r.data?.post?.status === 'published' && (r.data?.post?.metrics?.views || 0) > 0, JSON.stringify(r.data?.post?.metrics));
    ok('publish-now falls back to simulation (no Meta keys)', r.data?.post?.publishMode === 'simulated');
    const schedId = (await req('POST', '/posts', { token, body: { platform: 'facebook', content: 'Publish me later' } })).data?.post?._id;
    r = await req('POST', `/posts/${schedId}/publish`, { token });
    ok('publish a draft post', r.status === 200 && r.data?.post?.status === 'published' && !!r.data?.post?.publishedAt);
    r = await req('POST', '/posts', { token, body: { platform: 'instagram', content: 'From Post Studio', mediaUrl: 'data:image/jpeg;base64,/9j/abc', publishNow: true } });
    ok('post stores image (mediaUrl)', r.status === 201 && (r.data?.post?.mediaUrl || '').startsWith('data:image'));
    r = await req('POST', '/leads', { token, body: { name: 'Test Lead', source: 'instagram', value: 5000 } });
    ok('lead created', r.status === 201 && !!r.data?.lead?._id);
    r = await req('GET', '/leads', { token });
    ok('leads list (own only)', r.status === 200 && r.data?.items?.length === 1);

    console.log('\nCampaigns (WhatsApp + Instagram ads)');
    r = await req('POST', '/campaigns/estimate', { token, body: { channel: 'instagram', objective: 'leads', audience: { locations: ['Mumbai', 'Pune'], ageMin: 18, ageMax: 45 }, budget: { total: 5000 } } });
    ok('ad audience estimate', r.status === 200 && r.data?.audienceSize > 0 && r.data?.projection?.impressions > 0, JSON.stringify(r.data));

    r = await req('POST', '/campaigns/draft-copy', { token, body: { channel: 'instagram', objective: 'leads', product: '40% off sneakers' } });
    ok('AI drafts ad copy', r.status === 200 && !!r.data?.copy?.body && !!r.data?.copy?.cta, JSON.stringify(r.data));

    r = await req('POST', '/campaigns', { token, body: {
      name: 'Diwali Sale IG', channel: 'instagram', objective: 'leads', launch: true,
      audience: { locations: ['Mumbai'], ageMin: 18, ageMax: 40, gender: 'all', interests: ['fashion'] },
      creative: { headline: 'Big Sale', body: 'Shop now and save 40%', cta: 'Shop Now', hashtags: ['sale'] },
      budget: { total: 5000 },
    } });
    ok('instagram campaign launches (running)', r.status === 201 && r.data?.campaign?.status === 'running', JSON.stringify(r.data?.campaign?.status));
    const igId = r.data?.campaign?._id;
    ok('launched campaign shows live metrics', (r.data?.campaign?.metrics?.impressions || 0) > 0 && (r.data?.campaign?.metrics?.spend || 0) > 0);

    r = await req('GET', `/campaigns/${igId}`, { token });
    ok('campaign detail + rates', r.status === 200 && typeof r.data?.campaign?.rates?.ctr === 'number');

    r = await req('POST', `/campaigns/${igId}/pause`, { token });
    ok('pause campaign', r.status === 200 && r.data?.campaign?.status === 'paused');
    r = await req('POST', `/campaigns/${igId}/resume`, { token });
    ok('resume campaign', r.status === 200 && r.data?.campaign?.status === 'running');

    r = await req('POST', `/campaigns/${igId}/sync-leads`, { token });
    ok('import campaign leads to CRM', r.status === 200 && r.data?.created >= 0);

    r = await req('POST', '/campaigns', { token, body: {
      name: 'Weekend WA Blast', channel: 'whatsapp', objective: 'messages', launch: true,
      audience: { sourceList: 'custom', recipientCount: 800 },
      creative: { body: 'Hi {{name}}! Special offer for you', cta: 'Reply YES' },
      budget: { perMessage: 0.85 },
    } });
    ok('whatsapp broadcast launches', r.status === 201 && r.data?.campaign?.channel === 'whatsapp' && r.data?.campaign?.metrics?.sent > 0, JSON.stringify(r.data?.campaign?.metrics));

    r = await req('POST', '/campaigns/estimate', { token, body: { channel: 'meta', objective: 'leads', audience: { locations: ['Mumbai', 'Pune'], ageMin: 18, ageMax: 45 }, budget: { total: 6000 } } });
    ok('meta audience estimate', r.status === 200 && r.data?.audienceSize > 0 && r.data?.projection?.impressions > 0, JSON.stringify(r.data?.projection?.impressions));
    r = await req('POST', '/campaigns', { token, body: {
      name: 'Meta Diwali', channel: 'meta', objective: 'leads', launch: true,
      audience: { locations: ['Mumbai'], ageMin: 18, ageMax: 40, interests: ['fashion'] },
      placements: ['facebook_feed', 'instagram_feed', 'stories'],
      creative: { headline: 'Big Sale', body: 'Shop now & save 40%', cta: 'Shop Now' },
      budget: { total: 6000, daily: 6000 },
    } });
    ok('meta campaign launches across FB+IG', r.status === 201 && r.data?.campaign?.channel === 'meta' && r.data?.campaign?.status === 'running' && (r.data?.campaign?.metrics?.reach || 0) > 0, JSON.stringify(r.data?.campaign?.placements));

    r = await req('GET', '/campaigns', { token });
    ok('campaigns list (3 incl. meta)', r.status === 200 && r.data?.items?.length === 3 && r.data.items.some((c) => c.channel === 'meta'));

    r = await req('GET', '/dashboard', { token });
    ok('dashboard rolls up campaign stats', r.status === 200 && r.data?.overview?.stats?.campaignsTotal === 3 && r.data?.overview?.stats?.campaignReach > 0);

    console.log('\nContent Hub (unified feed)');
    r = await req('GET', '/content', { token });
    ok('content feed returns kpis + sections', r.status === 200 && r.data?.kpis && Array.isArray(r.data?.published) && Array.isArray(r.data?.upcoming));
    ok('feed merges posts + campaigns (published)', (r.data?.published?.length || 0) >= 3 && r.data.published.some((i) => i.kind === 'post') && r.data.published.some((i) => i.kind === 'campaign'), `published=${r.data?.published?.length}`);
    ok('feed kpis aggregate views', (r.data?.kpis?.views || 0) > 0);
    ok('scheduled post appears in upcoming', (r.data?.upcoming?.length || 0) >= 1);

    console.log('\nGoogle Ads (Pro feature)');
    r = await req('POST', '/google-ads/keywords', { token, body: { product: 'home cleaning service', location: 'Mumbai', dailyBudget: 600 } });
    ok('keyword planner returns rows + forecast', r.status === 200 && r.data?.keywords?.length > 0 && r.data?.forecast?.estClicks > 0, JSON.stringify(r.data?.forecast));
    ok('keyword rows have volume + cpc', typeof r.data?.keywords?.[0]?.monthlySearches === 'number' && r.data.keywords[0].cpc > 0);

    console.log('\nAuto scheduling (Pro feature)');
    r = await req('POST', '/posts/auto-plan', { token, body: { count: 4, platforms: ['instagram', 'facebook'], goal: 'engagement' } });
    ok('auto-plan returns posts with times', r.status === 200 && r.data?.posts?.length === 4 && !!r.data.posts[0].scheduledFor, JSON.stringify(r.data?.posts?.length));
    const planned = r.data?.posts || [];
    r = await req('POST', '/posts/auto-schedule', { token, body: { posts: planned } });
    ok('auto-schedule bulk-creates posts', r.status === 201 && r.data?.created === 4);

    console.log('\nWebsite Builder (Elite only)');
    r = await req('GET', '/site', { token }); // pro user
    ok('pro user blocked from website builder (403)', r.status === 403);

    const eliteEmail = `elite_${Date.now()}@test.com`;
    r = await req('POST', '/auth/register', { body: { name: 'Elite User', email: eliteEmail, password: 'secret123', company: 'Sunrise Cafe' } });
    const eliteToken = r.data?.token;
    await req('POST', '/plans/subscribe', { token: eliteToken, body: { tier: 'elite', billingCycle: 'monthly' } });
    r = await req('POST', '/site/generate', { token: eliteToken, body: { business: 'Sunrise Cafe', industry: 'cafe', audience: 'young families', goal: 'more bookings' } });
    const copy = r.data?.copy;
    ok('AI generates full site copy', r.status === 200 && !!copy?.heroHeadline && !!copy?.about);
    ok('site copy carries a unique design system', !!copy?.design?.style && !!copy?.design?.palette?.primary && !!copy?.design?.fontHeading, JSON.stringify(copy?.design));
    ok('site copy includes stats, services & reviews', (copy?.stats?.length || 0) >= 1 && (copy?.services?.length || 0) >= 1 && (copy?.reviews?.length || 0) >= 1);
    // Uniqueness: a different industry yields a different style archetype
    const copy2 = (await req('POST', '/site/generate', { token: eliteToken, body: { business: 'Verdict Law', industry: 'law firm' } })).data?.copy;
    ok('different industries get different designs', !!copy2?.design?.style && copy2.design.style !== copy.design.style, `${copy?.design?.style} vs ${copy2?.design?.style}`);

    // Live preview renders the draft to HTML without saving
    r = await req('POST', '/site/preview', { token: eliteToken, body: { name: 'Preview Co', industry: 'gym', hero: { headline: 'Get Fit' }, services: [{ title: 'PT', desc: '1:1', icon: '💪' }] } });
    ok('site preview renders HTML (no save)', r.status === 200 && (r.data?.html || '').includes('Preview Co') && r.data.html.includes('<!doctype html>'));

    r = await req('PUT', '/site', { token: eliteToken, body: { name: 'Sunrise Cafe', industry: 'cafe', design: copy.design, theme: copy.design.palette, hero: { headline: 'Welcome', subheadline: 'Best coffee' }, stats: copy.stats, services: copy.services, reviews: copy.reviews, contact: { whatsapp: '919800000000' }, socials: { instagram: 'https://instagram.com/x' } } });
    ok('save site (design + stats + reviews persist)', r.status === 200 && r.data?.site?.name === 'Sunrise Cafe' && (r.data?.site?.reviews?.length || 0) >= 1 && r.data?.site?.design?.style === copy.design.style);
    r = await req('POST', '/site/publish', { token: eliteToken });
    ok('publish site returns url', r.status === 200 && !!r.data?.url && r.data?.site?.status === 'published', r.data?.url);
    const slug = r.data?.site?.slug;
    const pub = await fetch(`http://localhost:${PORT}/site/${slug}`);
    const html = await pub.text();
    ok('public site serves animated HTML with sections', pub.status === 200 && html.includes('Sunrise Cafe') && html.includes('<!doctype html>') && html.includes('IntersectionObserver') && html.includes('id="reviews"') && html.includes('id="contact"'));

    console.log('\nBrand Kit + on-brand AI');
    r = await req('PUT', '/brand-kit', { token, body: { brandName: 'Glow Co', voice: 'fun, premium', keywords: ['organic', 'handmade'], audience: 'young women', about: 'Natural skincare' } });
    ok('save brand kit', r.status === 200 && r.data?.brandKit?.brandName === 'Glow Co');
    r = await req('GET', '/brand-kit', { token });
    ok('get brand kit', r.status === 200 && r.data?.brandKit?.keywords?.includes('organic'));

    console.log('\nContent repurpose');
    r = await req('POST', '/content/repurpose', { token, body: { idea: 'We launched same-day delivery', platforms: ['instagram', 'whatsapp'] } });
    ok('repurpose returns per-platform posts', r.status === 200 && r.data?.posts?.length === 2 && !!r.data.posts[0].content);

    console.log('\nAnalytics');
    r = await req('GET', '/analytics?days=30', { token });
    ok('analytics kpis + series', r.status === 200 && !!r.data?.kpis && Array.isArray(r.data?.series) && r.data.series.length === 30);
    ok('analytics channel breakdown + top posts', !!r.data?.channelBreakdown && Array.isArray(r.data?.topPosts));
    r = await req('POST', '/analytics/insights', { token, body: { stats: { reach: 1000, engagement: 80, leads: 5 } } });
    ok('AI insights generated', r.status === 200 && !!r.data?.insights?.headline && Array.isArray(r.data?.insights?.actions));

    console.log('\nCalendar (reschedule)');
    r = await req('POST', '/posts', { token, body: { platform: 'instagram', content: 'Reschedule me', scheduledFor: new Date(Date.now() + 86400000).toISOString() } });
    const rpId = r.data?.post?._id;
    const newWhen = new Date(Date.now() + 3 * 86400000).toISOString();
    r = await req('PATCH', `/posts/${rpId}`, { token, body: { scheduledFor: newWhen } });
    ok('reschedule a post (PATCH)', r.status === 200 && new Date(r.data?.post?.scheduledFor).getTime() === new Date(newWhen).getTime());

    console.log('\nWhatsApp Auto-Reply Bot');
    r = await req('POST', '/autoreply', { token, body: { name: 'Pricing', keywords: ['price', 'cost'], response: 'Our prices start at ₹499!' } });
    ok('create auto-reply rule', r.status === 201 && r.data?.rule?.keywords?.includes('price'));
    await req('POST', '/autoreply', { token, body: { name: 'Fallback', isFallback: true, response: 'Thanks, we will reply soon!' } });
    r = await req('POST', '/autoreply/simulate', { token, body: { message: 'what is the price?' } });
    ok('bot matches keyword rule', r.status === 200 && r.data?.reply?.includes('₹499'));
    r = await req('POST', '/autoreply/simulate', { token, body: { message: 'random unrelated text' } });
    ok('bot uses fallback when no match', r.status === 200 && r.data?.reply?.includes('reply soon'));
    r = await req('GET', '/autoreply', { token });
    ok('list auto-reply rules', r.status === 200 && r.data?.items?.length >= 2);
    r = await req('POST', '/autoreply/suggest', { token, body: {} });
    ok('AI suggests rules', r.status === 200 && r.data?.rules?.length > 0);

    console.log('\nWhatsApp Cloud API (webhook + connection)');
    // Webhook verification handshake (Meta calls this, no auth)
    const vRes = await fetch(`${BASE.replace('/api', '')}/api/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=verif_test&hub.challenge=CHAL123`);
    const vText = await vRes.text();
    ok('webhook verify returns challenge', vRes.status === 200 && vText === 'CHAL123');
    const vBad = await fetch(`${BASE.replace('/api', '')}/api/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=X`);
    ok('webhook rejects wrong verify token (403)', vBad.status === 403);

    r = await req('GET', '/whatsapp/status', { token });
    ok('whatsapp status (not configured in test)', r.status === 200 && r.data?.configured === false && !!r.data?.webhookUrl);

    r = await req('POST', '/whatsapp/test', { token, body: { to: '919800000000' } });
    ok('test send blocked when not connected (400)', r.status === 400);

    // Incoming message webhook → handler returns 200 and logs (auto-reply send is skipped when not configured)
    const inMsg = { entry: [{ changes: [{ value: { metadata: { phone_number_id: 'X' }, contacts: [{ profile: { name: 'Cust' } }], messages: [{ from: '919800000000', type: 'text', text: { body: 'what is the price?' } }] } }] }] };
    const inRes = await fetch(`${BASE}/webhook/whatsapp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(inMsg) });
    ok('incoming webhook accepted (200)', inRes.status === 200);
    await new Promise((r) => setTimeout(r, 400)); // let async handler run
    r = await req('GET', '/whatsapp/log', { token });
    ok('inbound message logged to live inbox', r.status === 200 && Array.isArray(r.data?.items));

    console.log('\nSocial publishing (Meta) + Razorpay webhook');
    r = await req('GET', '/social/status', { token });
    ok('social status endpoint', r.status === 200 && !!r.data?.meta?.facebook && !!r.data?.meta?.instagram, JSON.stringify(r.data?.meta));
    ok('FB/IG not configured in test (simulation)', r.data?.meta?.facebook?.configured === false && r.data?.meta?.instagram?.configured === false);

    // payment-config now reports webhook + production-readiness flags
    r = await req('GET', '/plans/payment-config', { token });
    ok('payment-config reports webhook + liveReady flags', 'webhook' in (r.data || {}) && 'liveReady' in (r.data || {}) && r.data.webhook === false && r.data.liveReady === false);

    // Razorpay webhook is public; with no secret set, an unsigned/forged call is rejected (400)
    const whRes = await fetch(`${BASE}/webhook/razorpay`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': 'forged' }, body: JSON.stringify({ event: 'payment.captured' }) });
    ok('razorpay webhook rejects unsigned/forged call (400)', whRes.status === 400);

    console.log('\nGating: free user cannot use banners');
    const email2 = `free_${Date.now()}@test.com`;
    r = await req('POST', '/auth/register', { body: { name: 'Free', email: email2, password: 'secret123' } });
    const freeToken = r.data?.token;
    r = await req('POST', '/banners', { token: freeToken, body: { prompt: 'x', platform: 'instagram' } });
    ok('free user blocked from banners (403)', r.status === 403);
    r = await req('POST', '/ai/chat', { token: freeToken, body: { message: 'hi' } });
    ok('free user blocked from AI chat (403)', r.status === 403);
    r = await req('POST', '/campaigns', { token: freeToken, body: { name: 'x', channel: 'instagram', audience: { locations: ['Mumbai'] }, creative: { body: 'x', cta: 'x' }, budget: { total: 100 } } });
    ok('free user blocked from campaigns (403)', r.status === 403);

    console.log(`\n\x1b[1mResult: ${pass} passed, ${fail} failed\x1b[0m`);
  } catch (e) {
    console.error('Test crashed:', e);
    fail++;
  } finally {
    await cleanup();
    process.exit(fail ? 1 : 0);
  }
})();

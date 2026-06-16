/**
 * Meta Graph API publisher — real Facebook Page + Instagram Business posting.
 *
 * Set these in user-backend/.env to go live (see SETUP.md → Meta publishing):
 *   META_PAGE_ID            - your Facebook Page's ID (Facebook posting)
 *   META_PAGE_ACCESS_TOKEN  - long-lived Page access token (used for BOTH FB & IG)
 *   META_IG_USER_ID         - your Instagram *Business* account's ID (Instagram posting)
 *   META_API_VERSION        - default v21.0                                  [optional]
 *
 * Without these, posts stay in SIMULATION mode (saved + metrics simulated, nothing
 * is sent to Meta). Facebook can post text-only; Instagram REQUIRES a public image
 * URL (no text-only posts allowed by Meta).
 */

const API_VERSION = process.env.META_API_VERSION || 'v21.0';
const GRAPH = 'https://graph.facebook.com';

const pageToken = () => process.env.META_PAGE_ACCESS_TOKEN || '';

export const isFacebookConfigured = () =>
  !!(process.env.META_PAGE_ID && process.env.META_PAGE_ACCESS_TOKEN);

export const isInstagramConfigured = () =>
  !!(process.env.META_IG_USER_ID && process.env.META_PAGE_ACCESS_TOKEN);

export const isMetaConfigured = () => isFacebookConfigured() || isInstagramConfigured();

/** Only http(s) URLs are publishable to Meta — data:/blob: URLs can't be fetched by Graph. */
export function publicImageUrl(url) {
  const u = String(url || '').trim();
  return /^https?:\/\//i.test(u) ? u : '';
}

async function graph(path, params) {
  const url = `${GRAPH}/${API_VERSION}/${path}`;
  const body = new URLSearchParams({ ...params, access_token: pageToken() });
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, status: res.status, error: data?.error?.message || 'request failed', data };
  return { ok: true, data };
}

async function graphGet(path, fields) {
  const url = `${GRAPH}/${API_VERSION}/${path}?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(pageToken())}`;
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  return res.ok ? data : null;
}

/**
 * Publish to a Facebook Page.
 * - With a public image  -> /{page-id}/photos (caption + image)
 * - Text only            -> /{page-id}/feed   (message)
 * Returns { ok, id, url, error }.
 */
export async function publishToFacebook(message, imageUrl) {
  if (!isFacebookConfigured()) return { ok: false, reason: 'not_configured' };
  const pageId = process.env.META_PAGE_ID;
  const img = publicImageUrl(imageUrl);

  const r = img
    ? await graph(`${pageId}/photos`, { url: img, caption: message || '' })
    : await graph(`${pageId}/feed`, { message: message || '' });

  if (!r.ok) return { ok: false, error: r.error, data: r.data };
  const postId = r.data.post_id || r.data.id;
  return { ok: true, id: postId, url: postId ? `https://facebook.com/${postId}` : '' };
}

/**
 * Publish to an Instagram Business account (2-step: create container, then publish).
 * REQUIRES a public image URL. Returns { ok, id, url, error }.
 */
export async function publishToInstagram(caption, imageUrl) {
  if (!isInstagramConfigured()) return { ok: false, reason: 'not_configured' };
  const img = publicImageUrl(imageUrl);
  if (!img) return { ok: false, error: 'Instagram needs a public image URL (an http(s) link), not a generated/in-browser image.' };
  const igId = process.env.META_IG_USER_ID;

  // 1. Create the media container.
  const created = await graph(`${igId}/media`, { image_url: img, caption: caption || '' });
  if (!created.ok) return { ok: false, error: created.error, data: created.data };
  const creationId = created.data.id;

  // 2. Publish the container.
  const published = await graph(`${igId}/media_publish`, { creation_id: creationId });
  if (!published.ok) return { ok: false, error: published.error, data: published.data };

  const mediaId = published.data.id;
  const info = mediaId ? await graphGet(mediaId, 'permalink') : null;
  return { ok: true, id: mediaId, url: info?.permalink || '' };
}

/** Display info for the connection panel / status endpoint (no secrets leaked). */
export function metaInfo() {
  return {
    facebook: { configured: isFacebookConfigured(), pageId: process.env.META_PAGE_ID || null },
    instagram: { configured: isInstagramConfigured(), igUserId: process.env.META_IG_USER_ID || null },
    hasToken: !!process.env.META_PAGE_ACCESS_TOKEN,
    apiVersion: API_VERSION,
  };
}

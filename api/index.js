import app from '../app.js';
import { connectDB } from '../src/config/db.js';

/**
 * Vercel serverless entry. Each invocation reuses a cached DB connection promise
 * (so warm functions don't reconnect), then hands the request to the Express app.
 */
let ready;
export default async function handler(req, res) {
  if (!ready) ready = connectDB().catch((e) => { ready = null; throw e; });
  await ready;
  return app(req, res);
}

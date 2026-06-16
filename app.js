import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import apiRoutes from './src/routes/index.js';
import { notFound, errorHandler } from './src/middleware/error.js';
import { isAIConfigured } from './src/utils/ai.js';
import { servePublicSite } from './src/controllers/siteController.js';

/**
 * The configured Express app (no DB connect, no listen) so it can be reused by:
 *  - server.js          → local dev / Render / Railway (calls app.listen)
 *  - api/index.js        → Vercel serverless function (exports the app as a handler)
 */
const app = express();

// Public, self-contained client websites (Elite Website Builder). Mounted BEFORE
// helmet so its inline styles / Google Fonts aren't blocked by the default CSP.
app.get('/site/:slug', servePublicSite);

app.use(helmet());
// Keep the raw body so we can verify WhatsApp + Razorpay webhook signatures.
app.use(express.json({ limit: '1mb', verify: (req, res, buf) => { req.rawBody = buf; } }));
app.use(express.urlencoded({ extended: true }));

const origins = (process.env.CLIENT_ORIGINS || 'http://localhost:5174')
  .split(',')
  .map((s) => s.trim());
app.use(cors({ origin: origins, credentials: true }));

if (process.env.NODE_ENV !== 'production') app.use(morgan('dev'));

app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false }));
app.use('/api/ai/chat', rateLimit({ windowMs: 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false }));

app.get('/', (req, res) => res.json({ service: 'asma-user-backend', status: 'ok', ai: isAIConfigured() ? 'live' : 'demo' }));
app.get('/api/health', (req, res) => res.json({ success: true, uptime: process.uptime(), ai: isAIConfigured() ? 'live' : 'demo' }));

app.use('/api', apiRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;

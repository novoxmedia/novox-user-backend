import 'dotenv/config';
import app from './app.js';
import { connectDB } from './src/config/db.js';
import { isAIConfigured } from './src/utils/ai.js';

// Local / long-running server (npm run dev, Render, Railway). On Vercel the app is
// served by api/index.js instead, so this file is not used there.
const PORT = process.env.PORT || 5000;
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`[USER-API] running on http://localhost:${PORT}`);
    console.log(`[USER-API] AI assistant: ${isAIConfigured() ? 'LIVE (Claude)' : 'DEMO mode (set ANTHROPIC_API_KEY for full AI)'}`);
  });
});

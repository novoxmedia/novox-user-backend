# NovoX Media — User Backend

Express + MongoDB + **Claude** API that powers the client app (`user-frontend`),
including the **24/7 AI assistant ("Nova")** and **AI auto banner creation**.

## Setup

```bash
cd user-backend
npm install
cp .env.example .env      # Windows: copy .env.example .env
npm run seed              # seeds the shared service catalogue
npm run dev               # starts on http://localhost:5000
```

`.env`:
- `MONGO_URI` — **same** Atlas string as admin-backend
- `JWT_SECRET` — **same** secret as admin-backend
- `ANTHROPIC_API_KEY` — your Claude key (leave blank to run the bot in **demo mode**)
- `AI_MODEL` — defaults to `claude-opus-4-8`; set `claude-haiku-4-5` to cut AI cost
- `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` — test/live keys from the Razorpay dashboard
  (leave blank to run billing in **demo mode** — plans activate instantly with no payment)

## Run the end-to-end test
```bash
npm test     # spins up an in-memory MongoDB and exercises the full client flow
```

> Without an `ANTHROPIC_API_KEY` the assistant still works in **demo mode** with helpful
> canned replies — so the whole app runs free until you switch on the real AI.

## API overview (base `/api`)
| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` · `/auth/login` | public | Sign up / sign in |
| GET | `/auth/me` · PATCH `/auth/profile` | auth | Profile |
| GET | `/plans` | public | Pricing (Deluxe/Pro/Elite) |
| GET | `/plans/payment-config` | auth | Tells the app if Razorpay is on |
| POST | `/plans/order` | auth | Create a Razorpay order (or demo) |
| POST | `/plans/verify` | auth | Verify payment signature & activate |
| POST | `/plans/subscribe` · `/plans/cancel` | auth | Activate (demo) / cancel |
| GET | `/plans/me` | auth | Current subscription |
| GET | `/services` | auth | Services with `locked` flag per plan |
| GET | `/dashboard` | auth | Personal overview + usage |
| POST | `/ai/chat` | auth | Chat with the 24/7 AI bot |
| GET/DELETE | `/ai/conversations[/:id]` | auth | Chat history |
| POST | `/banners` | Pro/Elite | AI banner concept generator |
| GET/POST/DELETE | `/posts` | auth | Schedule posts |
| GET/POST/PATCH/DELETE | `/leads` | auth | The client's own CRM |

## Cost note
The AI bot defaults to the most capable model (`claude-opus-4-8`). For high volume,
set `AI_MODEL=claude-haiku-4-5` in `.env` to reduce cost dramatically.
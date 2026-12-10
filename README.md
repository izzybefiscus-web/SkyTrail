# SkyTrail: AI trail camera analytics

Live web app (SaaS) by **Isabella Fiscus**. Hunters, researchers and landowners upload photos from
**any trail camera**; AI (Claude) identifies the species, count, buck/doe and behavior, reads the
time stamp, and a customizable dashboard shows activity by hour, camera and moon phase, the best
time to hunt, and a weekly AI scouting report. 100% online: nothing to install, no hardware.

## What's in here

| Path | What it does |
|---|---|
| `index.html`, `style.css` | Homepage (what it is, who it's for, pricing) |
| `signup.html`, `login.html`, `auth.js` | Create an account / log in |
| `app.html`, `app.js`, `app.css` | The dashboard: upload photos, charts, customize layout, upgrade |
| `api/*.js` | Vercel serverless functions (sign up, log in, AI analysis, report, Stripe checkout) |
| `lib/db.js` | Neon Postgres connection; creates the tables and the demo account automatically |
| `lib/ai.js` | Calls Claude (Anthropic API) to analyze photos and write reports |
| `lib/stripe.js` | Stripe Checkout: Basic $9.99/mo, Plus $19.99/mo, and a one-time $1 7-Day Trail Pass |

## Environment variables (set in Vercel, never in the code)

| Name | Where it comes from |
|---|---|
| `DATABASE_URL` | Added automatically when you connect a Neon database in Vercel → Storage |
| `ANTHROPIC_API_KEY` | console.anthropic.com → API keys |
| `STRIPE_SECRET_KEY` | dashboard.stripe.com → Developers → API keys (`sk_test_…` while testing) |
| `AUTH_SECRET` (optional) | Any long random string, signs the login cookie |

Check the setup at `/api/health` after deploying: it shows which settings are present (never their values).

## Demo account

`demo@demo.com` / `password123!` is created automatically the first time the app talks to the
database. It has the Plus plan (full paid access), needs no email verification, and comes with sample sightings.

## Database tables

- `users`: accounts (email, bcrypt password hash, plan, dashboard layout)
- `sightings`: one row per analyzed photo (species, count, time, camera, AI details, thumbnail)
- `payments`: Stripe checkout sessions

## Run locally (optional)

```
npm install
DATABASE_URL=postgres://... ANTHROPIC_API_KEY=... STRIPE_SECRET_KEY=... npm run dev
```

# 💜 SilverCare

A friendly AI companion for seniors, and a calm dashboard for the family who look out for them.

The senior talks to **Aria**, a cartoon nurse who blinks, waves and talks. Aria keeps track of
medicines, notices when a complaint keeps coming up, and lets the family know when something
needs them.

```
apps/api         Express server. Holds the data and every secret. Aria lives here (Claude).
apps/dashboard   Family dashboard. Next.js.
apps/mobile      The senior's phone app. Expo / React Native (iPhone and Android).
packages/shared  Types shared by the API and the dashboard.
```

## What it does

- **Senior's phone app** (iPhone and Android): talk to Aria by voice or by tapping, tick off
  medicines, see steps, heart rate and sleep from the watch (Apple Health / Health Connect),
  and a big **I need help** button.
- **Family dashboard**: how they're doing today, alerts, and the care plan (medicines,
  visits, family contacts). Family members sign in with email and password, and can invite
  each other.
- **Alerts** go to the family as pop-up notifications on their phone or computer (free),
  email (free with Resend) and, optionally, text messages (Twilio). They fire for "I need
  help", falls or emergencies Aria hears about, medicines missed by 2 hours, and the same
  complaint on 3 different days.
- The phone is connected once with a **6-digit pairing code** from the dashboard, so the
  senior never needs a password.

## Run it

Needs Node 20+. No accounts or keys needed to try it: with no `DATABASE_URL`, the API starts
in demo mode with made-up data (Dorothy and her daughter Sarah) and a scripted Aria.

```bash
npm install
npm run build -w @silvercare/shared
npm run dev:api          # http://localhost:4000
npm run dev:dashboard    # http://localhost:3000, sign in as demo@silvercare.app / silvercare-demo
```

The phone app is installed separately:

```bash
cd apps/mobile
npm install
npx expo start           # Expo Go works for everything except voice and watch data
```

In the app, tap **Try the demo**, or type a pairing code from the dashboard. On a real phone,
set `EXPO_PUBLIC_API_URL` to your computer's address (see `.env.example`).

**Putting it online for free, and building the phone app for your own iPhone and Android:**
see [docs/FREE-SETUP.md](docs/FREE-SETUP.md).

**Before any real senior uses it:** see [docs/BEFORE-REAL-USE.md](docs/BEFORE-REAL-USE.md).
Until then, use made-up data only.

## Checks

```bash
npm test                 # API tests: accounts, pairing, care plan, alerts, time zones
TEST_DATABASE_URL=postgres://... npm test   # also tests saving to a real Postgres
npm run typecheck        # API, dashboard, shared types
cd apps/mobile && npx tsc --noEmit
```

## How it fits together

| Part | Where | Notes |
| --- | --- | --- |
| Data | `apps/api/src/store.ts` | Everything about a senior, worked out in their own time zone |
| Saving | `apps/api/src/db.ts` | Any Postgres. One table of JSON documents, written through on every change |
| Sign-in | `apps/api/src/accounts.ts` | Family email + password (scrypt), phone pairing codes, invite codes. Only token hashes are stored |
| Alerts | `apps/api/src/notify.ts` | Browser push (keys made and saved automatically), Resend email, Twilio texts |
| Aria | `apps/api/src/aria.ts` | Claude with tools, or the scripted stand-in |
| Voice | `apps/mobile/src/voice.ts` | The phone's own speech recognition |
| Watch data | `apps/mobile/src/health.ts` | Apple Health (iPhone), Health Connect (Android), read-only |

## How Aria works

Each message goes to Claude with a short care context (today's medicines, upcoming visits,
steps) and four tools:

| Tool | What it does |
| --- | --- |
| `log_medication` | Ticks off a medicine when they say they took it |
| `note_health_concern` | Records a symptom. The same one on 3 separate days alerts the family |
| `record_mood` | Updates the mood card on the family dashboard |
| `alert_family` | Urgent alert for falls and emergencies |

Without an API key, a keyword-based stand-in does the same things, so the whole app works
for free.

## Known limits

- Watch data is read when the app is open (and every 15 minutes while it stays open), not
  in the background.
- One API server at a time (see docs/BEFORE-REAL-USE.md).
- On free Render, the API sleeps when idle unless the keep-awake workflow is on.
- Nothing here is reviewed for HIPAA or similar rules yet. See docs/BEFORE-REAL-USE.md.

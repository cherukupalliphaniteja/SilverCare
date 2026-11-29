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

## Run it

Needs Node 20+. No accounts or keys needed to try it: the API starts with demo data
(Dorothy and her daughter Sarah) and a scripted Aria.

```bash
npm install
npm run build -w @silvercare/shared
npm run dev:api          # http://localhost:4000
npm run dev:dashboard    # http://localhost:3000
```

The phone app is installed separately:

```bash
cd apps/mobile
npm install
npx expo start           # press i (iPhone simulator), a (Android), or scan the QR code with Expo Go
```

On a real phone, set `EXPO_PUBLIC_API_URL` to your computer's address (see `.env.example`).

To get the real Aria, put `ANTHROPIC_API_KEY` in `apps/api/.env`.

## Checks

```bash
npm test                 # API unit tests (medicine timing, concern tracking, scripted Aria)
npm run typecheck        # API, dashboard, shared types
cd apps/mobile && npx tsc --noEmit
```

## How Aria works

Each message goes to Claude with a short care context (today's medicines, upcoming visits,
steps) and four tools:

| Tool | What it does |
| --- | --- |
| `log_medication` | Ticks off a medicine when she says she took it |
| `note_health_concern` | Records a symptom. The same one on 3 separate days alerts the family |
| `record_mood` | Updates the mood card on the family dashboard |
| `alert_family` | Urgent alert for falls and emergencies |

Without an API key, a keyword-based stand-in does the same things, so the whole app can be
tried offline.

## What's not built yet

- **Watch and fitness-band data.** `apps/mobile/src/health.ts` is where Apple Health (iPhone)
  and Health Connect (Android) plug in. Both need native modules, so they only work in a
  custom development build (not Expo Go) and must be tested on real phones. The API already
  accepts readings at `POST /api/seniors/:id/health`.
- **Voice input.** Aria speaks her replies aloud (expo-speech); the senior types or taps quick
  replies for now. Speech-to-text needs a native module or a transcription service.
- **Accounts and a database.** Data lives in memory and resets on restart. Before real use:
  add sign-in for families, per-device credentials for the phone app (the phone currently
  calls the API without a key), and a database.
- **Real alerts.** Family alerts show on the dashboard; SMS or push notifications are next.
- **Health-data compliance.** Nothing here is reviewed for HIPAA or similar rules. Get advice
  before real health data goes in.

# Before a real senior uses SilverCare

Right now SilverCare is built and tested on free plans with **made-up data only**.
Before any real person's health information goes in, the items below need doing.
This is a practical checklist, not legal advice; a healthcare compliance adviser
should confirm what applies to you (for example HIPAA in the US, GDPR in the EU/UK).

## 1. Sign agreements with every service that touches health data

In the US, if SilverCare handles health information for a covered entity (or you
are one), each vendor that stores or processes it needs a **Business Associate
Agreement (BAA)**. Free plans don't offer one.

| Today (free, test data) | Swap for (BAA available) | What changes in SilverCare |
| --- | --- | --- |
| Neon / Supabase free | Supabase Team plan + HIPAA add-on, Neon (Business/Scale with HIPAA), AWS RDS, Google Cloud SQL, Azure Postgres | Only `DATABASE_URL` |
| Render free | Render with HIPAA workspace, Aptible, AWS/GCP/Azure under their BAA | Where the API runs; same code |
| Vercel Hobby | Vercel Enterprise with BAA, or host the dashboard with the API | Where the dashboard runs; same code |
| Claude API (no BAA) | Anthropic API with a signed BAA (zero data retention), or Claude through AWS Bedrock / Google Vertex under their BAA | `ANTHROPIC_API_KEY` (or a small change for Bedrock/Vertex) |
| Resend email | An email provider that signs a BAA (e.g. Paubox, AWS SES under AWS BAA), or keep emails free of health details | `RESEND_API_KEY`, or a new sender in `apps/api/src/notify.ts` |
| Twilio trial | Twilio with a BAA (HIPAA-eligible products), or keep texts free of health details | `TWILIO_*` |
| Browser push (Google/Apple/Mozilla push services) | Keep notification text generic ("Something needs your attention, open SilverCare") | One line in `notify.ts` |

Vendor plans and prices change, so confirm with each vendor that a BAA is
available on the plan you pick before signing up.

Every service is chosen by an environment variable, so swapping is a settings
change, not a rewrite.

## 2. Security work in the code

- [ ] **Audit log.** Record who viewed or changed each senior's record, and when
      (an append-only table). Needed for HIPAA's audit controls.
- [ ] **Encryption at rest.** The BAA-covered databases above encrypt disks by
      default; confirm it, and turn on encrypted backups.
- [ ] **Password and sign-in hardening.** Email verification, password reset,
      two-step sign-in for family accounts, and account lockout after repeated failures
      (today there's a simple per-IP rate limit).
- [ ] **Session timeout.** Family sessions last 60 days; shorten to match your policy.
- [ ] **Generic alert text.** Make email/text/push say "Rose needs your attention"
      without symptoms or medicine names, unless the channel is covered by a BAA.
- [ ] **Scale-out storage.** The API keeps a working copy in memory and saves to
      Postgres, which suits one server. Before running several servers, move to
      per-row queries.
- [ ] **Backups and restore test.** Turn on automatic backups and practise a restore.
- [ ] **Dependency and security review**, and a penetration test before launch.

## 3. People and consent

- [ ] **Consent screen** in the phone app and dashboard: what is collected (chats,
      medicines, steps, heart rate, sleep, blood pressure), who sees it, how long it's kept.
- [ ] **Privacy policy and terms**, linked from both apps and from the Health Connect
      permission screen (Google requires this) and App Store listing (Apple requires it).
- [ ] **Delete my data**: a way for the senior or family to delete everything.
- [ ] **Data retention**: decide how long chats and readings are kept; delete older ones.
- [ ] **Emergency wording**: make clear SilverCare is not an emergency service and
      doesn't replace calling 911 (or the local number).
- [ ] **Not medical advice**: Aria already avoids diagnosing; say so in the app too.

## 4. App stores

- [ ] Apple Developer Program ($99/year) for HealthKit apps on the App Store / TestFlight.
- [ ] Google Play Console ($25 once) and the **Health Connect declaration** in the
      Play Console. Google reviews health apps before granting Health Connect access.
- [ ] App privacy labels (Apple) and the Data safety form (Google).

## 5. Run a pilot

Start with a few families who understand it's new, collect feedback, and keep
a person on call for alerts until the system has proven itself.

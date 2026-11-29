# Run SilverCare on free plans

This gets the whole app running for testing at no cost: the API, the family
dashboard, the phone app on your iPhone and Android, and family alerts.

> **Test data only.** Use made-up people and made-up health details until
> everything in [BEFORE-REAL-USE.md](BEFORE-REAL-USE.md) is done. Free plans
> don't come with the agreements (BAAs) that real health data needs.

| Piece | Free service | What you need from it |
| --- | --- | --- |
| Database | [Neon](https://neon.tech) (or Supabase) | A Postgres connection URL |
| API | [Render](https://render.com) free web service | Nothing, it reads `render.yaml` |
| Family dashboard | [Vercel](https://vercel.com) Hobby | Nothing, it reads `apps/dashboard/vercel.json` |
| Family alerts | Browser notifications (built in), [Resend](https://resend.com) for email | A Resend API key (optional) |
| Phone app builds | [Expo](https://expo.dev) free plan (EAS Build) | An Expo account |
| Aria | Scripted Aria (built in) | Nothing. A Claude API key is optional and pay-as-you-go |
| Text messages | [Twilio](https://twilio.com) trial (optional) | Account SID, auth token, phone number |

Put each value in the place listed, never in a chat or a commit.

## 1. Try it on your computer first (5 minutes)

Needs Node 20 or newer.

```bash
npm install
npm run build -w @silvercare/shared
npm run dev:api          # http://localhost:4000, demo mode
npm run dev:dashboard    # http://localhost:3000
```

Sign in at http://localhost:3000 with `demo@silvercare.app` / `silvercare-demo`
to see the demo senior, Dorothy. Or create your own account and set up a
made-up person.

## 2. Database: Neon (free)

1. Sign up at neon.tech and create a project (any region near you).
2. Copy the **connection string**. It looks like
   `postgresql://user:password@ep-xxx.region.aws.neon.tech/neondb?sslmode=require`.
3. That's `DATABASE_URL`. The API creates its one table by itself on first start.

Using Supabase instead? Use **Project Settings → Database → Connection string →
Session pooler** (Render's free plan can't reach Supabase's direct IPv6 address).
Free Supabase projects pause after a week without use; unpause them in the
Supabase dashboard.

## 3. API: Render (free)

1. Sign up at render.com with GitHub and allow it to see this repository.
2. **New → Blueprint**, pick this repository. Render reads `render.yaml`.
3. Fill in:
   - `DATABASE_URL`: from step 2.
   - `DASHBOARD_URL`: leave empty for now; set it after step 4.
   - `RESEND_API_KEY` and `ANTHROPIC_API_KEY`: optional, leave empty.
4. When it's live, open `https://<your-api>.onrender.com/health`. You should
   see `"ok":true` and `"demo":false`.

Free Render services sleep after about 15 minutes without visits, and the
first visit after that takes about a minute. While asleep, missed-medicine
checks pause. To keep it awake for free, add a repository variable `API_URL`
(GitHub → Settings → Secrets and variables → Actions → Variables) set to your
API address. The **Keep API awake** workflow then pings it every 10 minutes.

## 4. Family dashboard: Vercel (free)

1. Sign up at vercel.com with GitHub. **Add New → Project**, import this repository.
2. Set **Root Directory** to `apps/dashboard`. Vercel finds Next.js and `vercel.json`.
3. Add an environment variable `SILVERCARE_API_URL` = your Render API address.
4. Deploy, then open the address Vercel gives you and create your family account.
5. Back in Render, set `DASHBOARD_URL` to this address so alert links point here.

## 5. Family alerts (free)

- **Pop-up notifications:** on the dashboard, press **🔔 Get alerts on this
  device**. Works in Chrome, Edge, Firefox and Safari on a computer, and Chrome on
  Android. On iPhone: open the dashboard in Safari, **Share → Add to Home Screen**,
  open it from the Home Screen, then press the button.
- **Email:** sign up at resend.com, create an API key, and set `RESEND_API_KEY` on
  Render. Until you verify a domain, Resend only delivers to your own sign-up email,
  which is enough for testing.
- **Text messages (optional, paid after the trial):** set `TWILIO_ACCOUNT_SID`,
  `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` on Render. A trial account only texts
  numbers you verify in Twilio.

Alerts go out when someone presses **I need help**, when Aria hears about a fall
or emergency, when a medicine is missed by more than 2 hours, and when the same
health complaint comes up on 3 different days.

## 6. Phone app on your Android (free)

Voice and watch data need the custom SilverCare build (not Expo Go).

```bash
cd apps/mobile
npm install
npx eas-cli@latest login
npx eas-cli@latest init          # links the app to your Expo account (first time only)
```

1. In `apps/mobile/eas.json`, replace `https://REPLACE-WITH-YOUR-API.onrender.com`
   with your Render API address.
2. Build: `npx eas-cli@latest build --profile preview --platform android`.
   It builds in Expo's cloud (the free plan includes a monthly allowance of builds)
   and gives you a link to an `.apk`.
3. Open the link on your Android phone, install it, and allow installing from that source.
4. Make sure the **Health Connect** app is installed (built into Android 14 and later;
   on older phones get it from the Play Store), and that your watch's app saves to it.
5. On the dashboard: **Care plan & settings → Show a pairing code**. Type it into the app.
6. In the app: **My health → Connect Health Connect**, and allow steps, heart rate,
   sleep and blood pressure.

## 7. Phone app on your iPhone (free, needs a Mac)

Apple only lets apps that read Apple Health onto an iPhone through Xcode or a paid
Apple Developer account ($99/year). The free way:

1. On a Mac, install Xcode from the App Store and sign in with your Apple ID
   (Xcode → Settings → Accounts).
2. Plug in your iPhone, and turn on **Developer Mode** on it (Settings → Privacy & Security).
3. Run:

   ```bash
   cd apps/mobile
   npm install
   EXPO_PUBLIC_API_URL=https://<your-api>.onrender.com npx expo run:ios --device --configuration Release
   ```

4. If Xcode asks for a team, pick your **Personal Team**. If the bundle id
   `com.silvercare.app` is taken, change `ios.bundleIdentifier` in `app.json` to
   something unique, like `com.<yourname>.silvercare`.
   If Xcode says your Personal Team can't use the HealthKit capability, a free
   account won't work for watch data on iPhone and you'd need the paid
   Apple Developer account. Everything else still works on iPhone.
5. On the iPhone: Settings → General → VPN & Device Management → trust your Apple ID.
6. Pair with a code as in step 6, then **My health → Connect Apple Health**.

With a free Apple ID the app stops opening after 7 days; run step 3 again to
reinstall it. A paid Apple Developer account removes the limit and lets you use
`eas build --platform ios` and TestFlight instead.

## 8. The real Aria (optional, pay-as-you-go)

The scripted Aria is free and handles medicines, pain, mood and emergencies with
simple keyword matching. For real conversations, create a key at
console.anthropic.com and set `ANTHROPIC_API_KEY` on Render. Each message costs a
small amount; set a monthly spend limit in the Anthropic console.

import "dotenv/config";
import { Accounts } from "./accounts.js";
import { Aria } from "./aria.js";
import { createApp } from "./app.js";
import { PostgresDocs, WriteBehind, type DocStore, MemoryDocs } from "./db.js";
import { Notifier, configFromEnv } from "./notify.js";
import { DEMO_SENIOR_ID, Store, seedDemo, type SeniorRecord } from "./store.js";

const port = Number(process.env.PORT) || 4000;
const apiKey = process.env.SILVERCARE_API_KEY || undefined;
const databaseUrl = process.env.DATABASE_URL || undefined;
const production = process.env.NODE_ENV === "production";
/** Demo mode: no database, so everything resets on restart, and the demo senior is open. */
const demo = !databaseUrl;

export const DEMO_LOGIN = { email: "demo@silvercare.app", password: "silvercare-demo" };

if (production && demo && process.env.SILVERCARE_ALLOW_DEMO !== "1") {
  console.error("Refusing to start in production without DATABASE_URL (set SILVERCARE_ALLOW_DEMO=1 to run the demo anyway).");
  process.exit(1);
}

async function main() {
  let docs: DocStore = new MemoryDocs();
  if (databaseUrl) {
    const pgDocs = new PostgresDocs(databaseUrl);
    await pgDocs.migrate();
    docs = pgDocs;
  }
  const writes = new WriteBehind(docs);

  const store = new Store();
  const accounts = new Accounts();
  const notifier = new Notifier(configFromEnv(), (seniorId) => accounts.familyOf(seniorId));

  // Load everything saved, then start saving changes.
  const saved = await docs.loadAll();
  for (const d of saved) {
    if (d.kind === "senior") store.load(d.data as SeniorRecord);
    else if (d.kind === "push" || d.kind === "config") notifier.load(d.kind, d.id, d.data);
    else accounts.load(d.kind, d.id, d.data);
  }
  store.events.changed = (id) => writes.mark("senior", id, () => store.record(id));
  accounts.save = (kind, id, read) => writes.mark(kind, id, read);
  notifier.save = (kind, id, read) => writes.mark(kind, id, read);
  notifier.ensureVapidKeys();

  store.events.alert = (senior, alert) => {
    notifier
      .send(senior, alert)
      .then((reached) => store.markAlertSent(senior.id, alert.id, reached))
      .catch((err) => console.error("[alert] sending failed:", err));
  };

  if (demo) {
    seedDemo(store);
    await accounts.ensureUser("Sarah (demo)", DEMO_LOGIN.email, DEMO_LOGIN.password, [DEMO_SENIOR_ID]);
  }

  const aria = new Aria(store);
  const corsOrigins = (process.env.CORS_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const server = createApp({ store, aria, accounts, notifier, apiKey, demo, corsOrigins }).listen(port, () => {
    console.log(`💜 SilverCare API on http://localhost:${port}`);
    console.log(`   Data: ${demo ? "demo (in memory, resets on restart)" : "Postgres"}`);
    if (demo) console.log(`   Demo family login: ${DEMO_LOGIN.email} / ${DEMO_LOGIN.password}`);
    console.log(`   Aria: ${aria.live ? "Claude" : "scripted stand-in (set ANTHROPIC_API_KEY for the real Aria)"}`);
    const ch = notifier.channels;
    console.log(`   Alerts: dashboard + browser notifications${ch.email ? " + email" : ""}${ch.text ? " + text messages" : ""}`);
  });

  // Missed medicines: check every 5 minutes.
  const check = () => {
    try {
      store.checkMissedDoses();
    } catch (err) {
      console.error("Missed-dose check failed:", err);
    }
  };
  check();
  const timer = setInterval(check, 5 * 60_000);

  const shutdown = async () => {
    clearInterval(timer);
    server.close();
    await writes.flush();
    await docs.close();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

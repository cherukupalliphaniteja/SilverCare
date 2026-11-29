import "dotenv/config";
import { Aria } from "./aria.js";
import { createApp } from "./app.js";
import { Store, seedDemo } from "./store.js";

const port = Number(process.env.PORT) || 4000;
const apiKey = process.env.SILVERCARE_API_KEY || undefined;

if (process.env.NODE_ENV === "production" && !apiKey) {
  console.error("Refusing to start in production without SILVERCARE_API_KEY.");
  process.exit(1);
}

const store = new Store();
seedDemo(store);
const aria = new Aria(store);

createApp({ store, aria, apiKey }).listen(port, () => {
  console.log(`💜 SilverCare API on http://localhost:${port}`);
  console.log(`   Aria: ${aria.live ? "Claude" : "scripted stand-in (set ANTHROPIC_API_KEY for the real Aria)"}`);
  console.log(`   API key check: ${apiKey ? "on" : "off (local development)"}`);
});

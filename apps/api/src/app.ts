import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import type { HealthMetrics } from "@silvercare/shared";
import { Aria } from "./aria.js";
import { NotFoundError, type Store } from "./store.js";

export interface AppOptions {
  store: Store;
  aria: Aria;
  /** When set, every /api request must send it in the x-silvercare-key header. */
  apiKey?: string;
}

export function createApp({ store, aria, apiKey }: AppOptions) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "64kb" }));

  app.get("/health", (_req, res) => {
    res.json({ ok: true, aria: aria.live ? "claude" : "scripted" });
  });

  app.use("/api", (req, res, next) => {
    if (apiKey && req.get("x-silvercare-key") !== apiKey) {
      res.status(401).json({ error: "Missing or wrong x-silvercare-key header." });
      return;
    }
    next();
  });

  const senior = (req: Request) => {
    const id = String(req.params.seniorId);
    if (!store.has(id)) throw new NotFoundError(`No senior with id ${id}`);
    return id;
  };

  app.get("/api/seniors", (_req, res) => {
    res.json(store.listSeniors());
  });

  app.get("/api/seniors/:seniorId/today", (req, res) => {
    res.json(store.today(senior(req)));
  });

  app.post("/api/seniors/:seniorId/chat", async (req, res) => {
    const id = senior(req);
    const text = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!text) {
      res.status(400).json({ error: "Send { message: string }." });
      return;
    }
    if (text.length > 2000) {
      res.status(400).json({ error: "Message is too long." });
      return;
    }
    res.json(await aria.chat(id, text));
  });

  app.post("/api/seniors/:seniorId/medications/:doseId/taken", (req, res) => {
    const dose = store.markTaken(senior(req), String(req.params.doseId));
    if (!dose) {
      res.status(404).json({ error: "No untaken dose with that id today." });
      return;
    }
    res.json(dose);
  });

  app.post("/api/seniors/:seniorId/health", (req, res) => {
    const id = senior(req);
    const body = req.body ?? {};
    const metrics: HealthMetrics = {};
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);
    if (num(body.steps) !== undefined) metrics.steps = Math.round(body.steps);
    if (num(body.heartRate) !== undefined) metrics.heartRate = Math.round(body.heartRate);
    if (num(body.sleepMinutes) !== undefined) metrics.sleepMinutes = Math.round(body.sleepMinutes);
    if (num(body.bloodPressure?.systolic) !== undefined && num(body.bloodPressure?.diastolic) !== undefined) {
      metrics.bloodPressure = { systolic: body.bloodPressure.systolic, diastolic: body.bloodPressure.diastolic };
    }
    if (typeof body.source === "string") metrics.source = body.source.slice(0, 60);
    res.json(store.updateHealth(id, metrics));
  });

  app.post("/api/seniors/:seniorId/help", (req, res) => {
    const id = senior(req);
    const name = store.senior(id).preferredName;
    const alert = store.raiseAlert(id, "urgent", "🆘", `${name} pressed "I need help"`, "Please call her now.");
    store.addTimeline(id, "🆘", `Pressed "I need help".`);
    res.status(201).json(alert);
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof NotFoundError) {
      res.status(404).json({ error: err.message });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Something went wrong." });
  });

  return app;
}

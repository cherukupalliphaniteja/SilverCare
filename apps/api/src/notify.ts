import * as webpush from "web-push";
import type { PushSubscription } from "web-push";
import type { FamilyAlert, Senior, User } from "@silvercare/shared";
import type { DocKind } from "./db.js";

/**
 * Tells the family when an alert is raised. Every channel is optional:
 *
 * - Browser notifications (free, no account): family members switch them on
 *   in the dashboard. The signing keys are made once and saved in the database.
 * - Email through Resend (free plan: 3,000 a month). Set RESEND_API_KEY.
 * - Text messages through Twilio (paid after the trial). Set TWILIO_* to use it.
 *
 * Alerts always show on the dashboard and in the server log, whatever is set up.
 */

export interface NotifyConfig {
  resendApiKey?: string;
  emailFrom?: string;
  twilio?: { accountSid: string; authToken: string; from: string };
  /** Where links in messages point, e.g. https://silvercare.vercel.app */
  dashboardUrl?: string;
  vapidSubject?: string;
}

interface PushRecord {
  userId: string;
  subscription: PushSubscription;
  createdAt: string;
}

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

type SaveFn = (kind: DocKind, id: string, read: () => unknown | undefined) => void;
type Fetch = typeof fetch;

export function configFromEnv(env = process.env): NotifyConfig {
  const twilio =
    env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM
      ? { accountSid: env.TWILIO_ACCOUNT_SID, authToken: env.TWILIO_AUTH_TOKEN, from: env.TWILIO_FROM }
      : undefined;
  return {
    resendApiKey: env.RESEND_API_KEY || undefined,
    emailFrom: env.ALERT_EMAIL_FROM || "SilverCare <onboarding@resend.dev>",
    twilio,
    dashboardUrl: env.DASHBOARD_URL || undefined,
    vapidSubject: env.VAPID_SUBJECT || "mailto:alerts@silvercare.invalid",
  };
}

export class Notifier {
  private pushes = new Map<string, PushRecord>();
  private vapid?: VapidKeys;
  save: SaveFn = () => {};

  constructor(
    private config: NotifyConfig,
    /** Family members who should hear about this senior. */
    private familyOf: (seniorId: string) => User[],
    private fetchImpl: Fetch = fetch,
    private sendPush: typeof webpush.sendNotification = (...args) => webpush.sendNotification(...args),
  ) {}

  load(kind: DocKind, id: string, data: unknown): void {
    if (kind === "push") this.pushes.set(id, data as PushRecord);
    if (kind === "config" && id === "vapid") this.vapid = data as VapidKeys;
  }

  /** Makes the browser-notification keys the first time, then reuses the saved ones. */
  ensureVapidKeys(): VapidKeys {
    if (!this.vapid) {
      this.vapid = webpush.generateVAPIDKeys();
      this.save("config", "vapid", () => this.vapid);
    }
    return this.vapid;
  }

  get channels() {
    return { push: true, email: Boolean(this.config.resendApiKey), text: Boolean(this.config.twilio) };
  }

  get vapidPublicKey(): string {
    return this.ensureVapidKeys().publicKey;
  }

  subscribe(userId: string, subscription: PushSubscription): void {
    if (!subscription?.endpoint || !/^https:\/\//.test(subscription.endpoint) || !subscription.keys?.p256dh || !subscription.keys?.auth) {
      throw new Error("Not a valid push subscription.");
    }
    const id = Buffer.from(subscription.endpoint).toString("base64url").slice(-120);
    this.pushes.set(id, { userId, subscription, createdAt: new Date().toISOString() });
    this.save("push", id, () => this.pushes.get(id));
  }

  unsubscribe(userId: string, endpoint: string): void {
    for (const [id, p] of this.pushes) {
      if (p.userId === userId && p.subscription.endpoint === endpoint) {
        this.pushes.delete(id);
        this.save("push", id, () => undefined);
      }
    }
  }

  hasPush(userId: string): boolean {
    return [...this.pushes.values()].some((p) => p.userId === userId);
  }

  /** Sends a plain email when email is set up. Returns false when it isn't. */
  async sendEmail(to: string, subject: string, text: string): Promise<boolean> {
    if (!this.config.resendApiKey) return false;
    await this.email(to, subject, text);
    return true;
  }

  /** Sends one alert on every channel that is set up. Returns who it reached. */
  async send(senior: Senior, alert: FamilyAlert): Promise<string[]> {
    const name = senior.preferredName;
    const headline = `${alert.emoji} ${alert.title}`;
    const link = this.config.dashboardUrl ?? "";
    const reached: string[] = [];
    console.log(`[alert] ${senior.name}: ${alert.level} · ${alert.title} · ${alert.detail}`);

    const family = this.familyOf(senior.id);
    const tasks: Promise<void>[] = [];

    // Browser notifications
    const keys = this.ensureVapidKeys();
    for (const [id, p] of this.pushes) {
      const user = family.find((u) => u.id === p.userId);
      if (!user) continue;
      tasks.push(
        this.sendPush(
          p.subscription,
          JSON.stringify({ title: headline, body: alert.detail, url: link || "/", tag: alert.id, urgent: alert.level === "urgent" }),
          { vapidDetails: { subject: this.config.vapidSubject!, publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: 24 * 3600, urgency: alert.level === "urgent" ? "high" : "normal" },
        )
          .then(() => void reached.push(`${user.name} (notification)`))
          .catch((err: { statusCode?: number; message?: string }) => {
            // 404/410: the browser dropped the subscription, so forget it.
            if (err.statusCode === 404 || err.statusCode === 410) {
              this.pushes.delete(id);
              this.save("push", id, () => undefined);
            } else console.error(`[alert] push to ${user.name} failed: ${err.message ?? err}`);
          }),
      );
    }

    // Email
    if (this.config.resendApiKey) {
      for (const user of family) {
        tasks.push(
          this.email(user.email, `SilverCare: ${alert.title}`, emailBody(name, alert, link))
            .then(() => void reached.push(`${user.name} (email)`))
            .catch((err) => console.error(`[alert] email to ${user.name} failed: ${(err as Error).message}`)),
        );
      }
    }

    // Text messages
    if (this.config.twilio) {
      for (const c of senior.familyContacts) {
        if (c.textAlerts === false || !c.phone) continue;
        tasks.push(
          this.text(c.phone, `SilverCare ${headline}. ${alert.detail}${link ? ` ${link}` : ""}`)
            .then(() => void reached.push(`${c.name} (text)`))
            .catch((err) => console.error(`[alert] text to ${c.name} failed: ${(err as Error).message}`)),
        );
      }
    }

    await Promise.all(tasks);
    return reached;
  }

  private async email(to: string, subject: string, text: string): Promise<void> {
    const res = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${this.config.resendApiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: this.config.emailFrom, to: [to], subject, text }),
    });
    if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }

  private async text(to: string, body: string): Promise<void> {
    const t = this.config.twilio!;
    const res = await this.fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(t.accountSid)}/Messages.json`, {
      method: "POST",
      headers: {
        authorization: `Basic ${Buffer.from(`${t.accountSid}:${t.authToken}`).toString("base64")}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: to, From: t.from, Body: body.slice(0, 600) }).toString(),
    });
    if (!res.ok) throw new Error(`Twilio answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
}

function emailBody(name: string, alert: FamilyAlert, link: string): string {
  return [
    `${alert.emoji} ${alert.title}`,
    "",
    alert.detail,
    "",
    alert.level === "urgent" ? `Please check on ${name} now.` : `No rush, but worth a look today.`,
    link ? `\nOpen the SilverCare dashboard: ${link}` : "",
    "\n— Aria, from SilverCare 💜",
  ].join("\n");
}

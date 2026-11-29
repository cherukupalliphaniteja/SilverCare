import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Device, Role, ShareCode, User } from "@silvercare/shared";
import type { DocKind } from "./db.js";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

/**
 * Family logins and paired phones.
 *
 * - Family members sign up with email and password (scrypt-hashed) and get a
 *   session token. Each family member can see the seniors they set up or were
 *   invited to.
 * - The senior's phone never gets a password. A family member shows a 6-digit
 *   pairing code on the dashboard, the senior types it into the app once, and
 *   the phone gets its own token that only works for that one senior.
 *
 * Only hashes of tokens are stored, so a copy of the database can't be used to sign in.
 */

export interface UserRecord extends User {
  passwordHash: string;
  seniorIds: string[];
  createdAt: string;
}

interface SessionRecord {
  userId: string;
  createdAt: string;
  expiresAt: string;
}

interface DeviceRecord extends Device {
  seniorId: string;
}

interface CodeRecord {
  kind: "pair" | "invite" | "reset";
  /** For a reset code: empty. */
  seniorId: string;
  /** For a reset code: the user whose password it resets. */
  createdBy: string;
  expiresAt: string;
  /** Wrong guesses so far (reset codes only). */
  misses?: number;
}

export const SESSION_DAYS = 60;
export const PAIR_CODE_MINUTES = 15;
export const INVITE_CODE_DAYS = 7;
export const MIN_PASSWORD = 8;
export const RESET_CODE_MINUTES = 30;
/** Wrong guesses before a reset code stops working. */
export const RESET_CODE_TRIES = 5;

export class AuthError extends Error {
  constructor(
    message: string,
    public status = 401,
  ) {
    super(message);
  }
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newToken(prefix: string): string {
  return `${prefix}_${randomBytes(32).toString("base64url")}`;
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 32);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [algo, salt, key] = stored.split("$");
  if (algo !== "scrypt" || !salt || !key) return false;
  const expected = Buffer.from(key, "base64");
  const actual = await scryptAsync(password, Buffer.from(salt, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function publicUser(u: UserRecord): User {
  return { id: u.id, email: u.email, name: u.name, role: u.role ?? "caregiver" };
}

/** Hook the database layer uses to save changes. `read` returns undefined when deleted. */
export type SaveFn = (kind: DocKind, id: string, read: () => unknown | undefined) => void;

export class Accounts {
  private users = new Map<string, UserRecord>();
  private sessions = new Map<string, SessionRecord>();
  private devices = new Map<string, DeviceRecord>();
  private codes = new Map<string, CodeRecord>();
  save: SaveFn = () => {};

  constructor(private clock: () => Date = () => new Date()) {}

  load(kind: DocKind, id: string, data: unknown): void {
    if (kind === "user") this.users.set(id, data as UserRecord);
    else if (kind === "session") this.sessions.set(id, data as SessionRecord);
    else if (kind === "device") this.devices.set(id, data as DeviceRecord);
    else if (kind === "code") this.codes.set(id, data as CodeRecord);
  }

  private saveUser(u: UserRecord) {
    this.save("user", u.id, () => this.users.get(u.id));
  }

  private findByEmail(email: string): UserRecord | undefined {
    const e = normalizeEmail(email);
    for (const u of this.users.values()) if (u.email === e) return u;
    return undefined;
  }

  async signUp(name: string, email: string, password: string, role: Role = "caregiver"): Promise<{ token: string; user: User }> {
    const e = normalizeEmail(email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new AuthError("Please enter a valid email address.", 400);
    if (password.length < MIN_PASSWORD) throw new AuthError(`Passwords need at least ${MIN_PASSWORD} characters.`, 400);
    if (!name.trim()) throw new AuthError("Please enter your name.", 400);
    if (this.findByEmail(e)) throw new AuthError("There is already an account with that email. Try signing in.", 409);
    const user: UserRecord = {
      id: randomUUID(),
      email: e,
      name: name.trim().slice(0, 80),
      role,
      passwordHash: await hashPassword(password),
      seniorIds: [],
      createdAt: this.clock().toISOString(),
    };
    this.users.set(user.id, user);
    this.saveUser(user);
    return { token: this.startSession(user.id), user: publicUser(user) };
  }

  async signIn(email: string, password: string): Promise<{ token: string; user: User }> {
    const user = this.findByEmail(email);
    // Hash anyway when the account doesn't exist, so timing doesn't reveal which emails exist.
    const ok = user ? await checkPassword(password, user.passwordHash) : (await hashPassword(password), false);
    if (!user || !ok) throw new AuthError("That email and password don't match.");
    return { token: this.startSession(user.id), user: publicUser(user) };
  }

  /** Creates (or replaces) an account with a known password. Used for the demo login. */
  async ensureUser(name: string, email: string, password: string, seniorIds: string[]): Promise<UserRecord> {
    const existing = this.findByEmail(email);
    if (existing) return existing;
    await this.signUp(name, email, password);
    const user = this.findByEmail(email)!;
    user.seniorIds = seniorIds;
    this.saveUser(user);
    return user;
  }

  private startSession(userId: string): string {
    const token = newToken("scs");
    const now = this.clock();
    const id = hashToken(token);
    this.sessions.set(id, {
      userId,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + SESSION_DAYS * 86_400_000).toISOString(),
    });
    this.save("session", id, () => this.sessions.get(id));
    return token;
  }

  signOut(token: string): void {
    const id = hashToken(token);
    if (this.sessions.delete(id)) this.save("session", id, () => undefined);
  }

  /** The family member a session token belongs to, if it is valid. */
  userForToken(token: string): UserRecord | undefined {
    const id = hashToken(token);
    const s = this.sessions.get(id);
    if (!s) return undefined;
    if (new Date(s.expiresAt) <= this.clock()) {
      this.sessions.delete(id);
      this.save("session", id, () => undefined);
      return undefined;
    }
    return this.users.get(s.userId);
  }

  /** The senior a phone token belongs to, if it is valid. */
  deviceForToken(token: string): DeviceRecord | undefined {
    const d = this.devices.get(hashToken(token));
    if (d) {
      const now = this.clock();
      // Save "last seen" at most every 10 minutes.
      if (!d.lastSeenAt || now.getTime() - new Date(d.lastSeenAt).getTime() > 600_000) {
        d.lastSeenAt = now.toISOString();
        const id = hashToken(token);
        this.save("device", id, () => this.devices.get(id));
      }
    }
    return d;
  }

  grant(userId: string, seniorId: string): void {
    const u = this.users.get(userId);
    if (!u) throw new AuthError("No such user.", 404);
    if (!u.seniorIds.includes(seniorId)) {
      u.seniorIds.push(seniorId);
      this.saveUser(u);
    }
  }

  /** Family members who can see this senior. */
  familyOf(seniorId: string): User[] {
    return [...this.users.values()].filter((u) => u.seniorIds.includes(seniorId)).map(publicUser);
  }

  // ---- Codes ---------------------------------------------------------------

  private newCode(kind: CodeRecord["kind"], seniorId: string, createdBy: string): ShareCode {
    this.dropExpiredCodes();
    let code: string;
    do {
      code =
        kind === "pair"
          ? String(randomInt(0, 1_000_000)).padStart(6, "0")
          : randomBytes(6).toString("base64url").replace(/[-_]/g, "x").slice(0, 8).toUpperCase();
    } while (this.codes.has(code));
    const now = this.clock().getTime();
    const ttl = kind === "pair" ? PAIR_CODE_MINUTES * 60_000 : INVITE_CODE_DAYS * 86_400_000;
    const record: CodeRecord = { kind, seniorId, createdBy, expiresAt: new Date(now + ttl).toISOString() };
    this.codes.set(code, record);
    this.save("code", code, () => this.codes.get(code));
    return { code, expiresAt: record.expiresAt };
  }

  private takeCode(kind: CodeRecord["kind"], raw: string): CodeRecord {
    const code = raw.replace(/\s|-/g, "").toUpperCase();
    const record = this.codes.get(code);
    if (!record || record.kind !== kind || new Date(record.expiresAt) <= this.clock()) {
      throw new AuthError(kind === "pair" ? "That code didn't work. Ask your family for a new one." : "That invite code didn't work or has expired.", 400);
    }
    this.codes.delete(code);
    this.save("code", code, () => undefined);
    return record;
  }

  private dropExpiredCodes(): void {
    const now = this.clock();
    for (const [code, r] of this.codes) {
      if (new Date(r.expiresAt) <= now) {
        this.codes.delete(code);
        this.save("code", code, () => undefined);
      }
    }
  }

  // ---- Forgotten passwords ---------------------------------------------------

  /**
   * Makes a 6-digit code to reset this email's password, replacing any earlier one.
   * Returns undefined when there is no such account (callers must not reveal that).
   */
  startReset(email: string): { code: string; user: User } | undefined {
    const user = this.findByEmail(email);
    if (!user) return undefined;
    this.dropExpiredCodes();
    for (const [code, r] of this.codes) {
      if (r.kind === "reset" && r.createdBy === user.id) {
        this.codes.delete(code);
        this.save("code", code, () => undefined);
      }
    }
    let code: string;
    do code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    while (this.codes.has(`reset:${code}`));
    const key = `reset:${code}`;
    const record: CodeRecord = {
      kind: "reset",
      seniorId: "",
      createdBy: user.id,
      expiresAt: new Date(this.clock().getTime() + RESET_CODE_MINUTES * 60_000).toISOString(),
      misses: 0,
    };
    this.codes.set(key, record);
    this.save("code", key, () => this.codes.get(key));
    return { code, user: publicUser(user) };
  }

  /** Checks the code, sets the new password, signs out everywhere else, and signs in here. */
  async finishReset(email: string, rawCode: string, password: string): Promise<{ token: string; user: User }> {
    const bad = new AuthError("That code didn't work or has expired. Ask for a new one.", 400);
    const user = this.findByEmail(email);
    if (!user) throw bad;
    const mine = [...this.codes].find(([, r]) => r.kind === "reset" && r.createdBy === user.id);
    if (!mine) throw bad;
    const [key, record] = mine;
    if (new Date(record.expiresAt) <= this.clock()) {
      this.codes.delete(key);
      this.save("code", key, () => undefined);
      throw bad;
    }
    if (key !== `reset:${rawCode.replace(/\D/g, "")}`) {
      record.misses = (record.misses ?? 0) + 1;
      if (record.misses >= RESET_CODE_TRIES) this.codes.delete(key);
      this.save("code", key, () => this.codes.get(key));
      throw bad;
    }
    if (password.length < MIN_PASSWORD) throw new AuthError(`Passwords need at least ${MIN_PASSWORD} characters.`, 400);
    this.codes.delete(key);
    this.save("code", key, () => undefined);
    user.passwordHash = await hashPassword(password);
    this.saveUser(user);
    for (const [id, s] of this.sessions) {
      if (s.userId === user.id) {
        this.sessions.delete(id);
        this.save("session", id, () => undefined);
      }
    }
    return { token: this.startSession(user.id), user: publicUser(user) };
  }

  pairingCode(seniorId: string, createdBy: string): ShareCode {
    return this.newCode("pair", seniorId, createdBy);
  }

  inviteCode(seniorId: string, createdBy: string): ShareCode {
    return this.newCode("invite", seniorId, createdBy);
  }

  /** The senior's phone trades a pairing code for its own token. */
  pairDevice(code: string, deviceName: string): { token: string; seniorId: string } {
    const record = this.takeCode("pair", code);
    const token = newToken("scd");
    const id = hashToken(token);
    this.devices.set(id, {
      id: randomUUID(),
      seniorId: record.seniorId,
      name: deviceName.trim().slice(0, 60) || "Phone",
      pairedAt: this.clock().toISOString(),
    });
    this.save("device", id, () => this.devices.get(id));
    return { token, seniorId: record.seniorId };
  }

  acceptInvite(userId: string, code: string): string {
    const record = this.takeCode("invite", code);
    this.grant(userId, record.seniorId);
    return record.seniorId;
  }

  listDevices(seniorId: string): Device[] {
    return [...this.devices.values()]
      .filter((d) => d.seniorId === seniorId)
      .map(({ seniorId: _s, ...d }) => d);
  }

  revokeDevice(seniorId: string, deviceId: string): void {
    for (const [hash, d] of this.devices) {
      if (d.seniorId === seniorId && d.id === deviceId) {
        this.devices.delete(hash);
        this.save("device", hash, () => undefined);
        return;
      }
    }
    throw new AuthError("No phone with that id.", 404);
  }
}

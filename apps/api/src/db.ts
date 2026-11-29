import pg from "pg";

/**
 * Saves everything as JSON documents in one Postgres table.
 *
 * SilverCare keeps its working data in memory and writes each change through
 * to Postgres, so a restart (or a free host going to sleep) loses nothing.
 * Any Postgres works: Supabase and Neon both have free plans. Set DATABASE_URL.
 *
 * This suits one API instance. Running several at once would need real
 * per-row queries instead of a load-at-start cache.
 */

export type DocKind = "senior" | "user" | "session" | "device" | "code" | "push" | "config";

export interface Doc {
  kind: DocKind;
  id: string;
  data: unknown;
}

export interface DocStore {
  loadAll(): Promise<Doc[]>;
  put(kind: DocKind, id: string, data: unknown): Promise<void>;
  remove(kind: DocKind, id: string): Promise<void>;
  close(): Promise<void>;
}

/** No database: nothing is saved. Used for the demo and in tests. */
export class MemoryDocs implements DocStore {
  docs = new Map<string, Doc>();
  async loadAll() {
    return [...this.docs.values()];
  }
  async put(kind: DocKind, id: string, data: unknown) {
    this.docs.set(`${kind}:${id}`, { kind, id, data: structuredClone(data) });
  }
  async remove(kind: DocKind, id: string) {
    this.docs.delete(`${kind}:${id}`);
  }
  async close() {}
}

export class PostgresDocs implements DocStore {
  private pool: pg.Pool;

  constructor(connectionString: string) {
    // Hosted Postgres (Supabase, Neon, Render) needs TLS; a local one usually doesn't.
    const local = /@(localhost|127\.0\.0\.1)(:|\/)/.test(connectionString);
    this.pool = new pg.Pool({
      connectionString,
      max: 5,
      ssl: local || /sslmode=disable/.test(connectionString) ? undefined : { rejectUnauthorized: false },
    });
  }

  async migrate(): Promise<void> {
    await this.pool.query(`
      create table if not exists silvercare_docs (
        kind text not null,
        id text not null,
        data jsonb not null,
        updated_at timestamptz not null default now(),
        primary key (kind, id)
      )`);
  }

  async loadAll(): Promise<Doc[]> {
    const { rows } = await this.pool.query<Doc>("select kind, id, data from silvercare_docs");
    return rows;
  }

  async put(kind: DocKind, id: string, data: unknown): Promise<void> {
    await this.pool.query(
      `insert into silvercare_docs (kind, id, data, updated_at) values ($1, $2, $3, now())
       on conflict (kind, id) do update set data = excluded.data, updated_at = now()`,
      [kind, id, JSON.stringify(data)],
    );
  }

  async remove(kind: DocKind, id: string): Promise<void> {
    await this.pool.query("delete from silvercare_docs where kind = $1 and id = $2", [kind, id]);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

/**
 * Batches writes: a change marks a document dirty, and dirty documents are
 * written shortly after (or on flush). Writes to the same document never overlap.
 */
export class WriteBehind {
  private dirty = new Map<string, { kind: DocKind; id: string; read: () => unknown | undefined }>();
  private timer?: NodeJS.Timeout;
  private running: Promise<void> = Promise.resolve();

  constructor(
    private docs: DocStore,
    private delayMs = 200,
  ) {}

  /** `read` returns the data to save, or undefined to delete the document. */
  mark(kind: DocKind, id: string, read: () => unknown | undefined): void {
    this.dirty.set(`${kind}:${id}`, { kind, id, read });
    if (!this.timer) this.timer = setTimeout(() => void this.flush(), this.delayMs);
  }

  flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    const batch = [...this.dirty.values()];
    this.dirty.clear();
    this.running = this.running.then(async () => {
      for (const { kind, id, read } of batch) {
        try {
          const data = read();
          if (data === undefined) await this.docs.remove(kind, id);
          else await this.docs.put(kind, id, data);
        } catch (err) {
          console.error(`Could not save ${kind} ${id}:`, (err as Error).message);
          // Try again on the next write.
          this.dirty.set(`${kind}:${id}`, { kind, id, read });
        }
      }
    });
    return this.running;
  }
}

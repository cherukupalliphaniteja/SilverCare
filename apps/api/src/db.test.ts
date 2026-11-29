import { describe, expect, it } from "vitest";
import { PostgresDocs, WriteBehind } from "./db.js";

/** Runs only when TEST_DATABASE_URL points at a scratch Postgres database. */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("Postgres storage", () => {
  it("saves, updates and deletes documents", async () => {
    const docs = new PostgresDocs(url!);
    await docs.migrate();
    await docs.remove("senior", "test-rose");
    const writes = new WriteBehind(docs, 10);
    let data: unknown = { name: "Rose", n: 1 };
    writes.mark("senior", "test-rose", () => data);
    data = { name: "Rose", n: 2 };
    await writes.flush();
    let all = await docs.loadAll();
    expect(all.find((d) => d.id === "test-rose")?.data).toEqual({ name: "Rose", n: 2 });
    writes.mark("senior", "test-rose", () => undefined);
    await writes.flush();
    all = await docs.loadAll();
    expect(all.find((d) => d.id === "test-rose")).toBeUndefined();
    await docs.close();
  });
});

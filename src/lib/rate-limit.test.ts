// Real SQL against an in-memory Postgres (PGlite), with the real migrations.
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";

vi.mock("server-only", () => ({}));

const client = new PGlite();
const testDb = drizzle({ client, schema });
vi.mock("@/db", () => ({ db: testDb }));

const { consumeRateLimit, RATE_LIMITS } = await import("./rate-limit");

for (const file of readdirSync("db/migrations").filter((f) => f.endsWith(".sql")).sort()) {
  const migration = readFileSync(`db/migrations/${file}`, "utf8");
  for (const statement of migration.split("--> statement-breakpoint")) await client.exec(statement);
}

beforeEach(async () => {
  await client.exec(`delete from action_rate_limits;`);
});

describe("consumeRateLimit", () => {
  it("allows up to the limit, then refuses until the window resets", async () => {
    const { max } = RATE_LIMITS.deleteItem;
    for (let i = 0; i < max; i++) {
      expect((await consumeRateLimit("deleteItem", "user:alice")).allowed).toBe(true);
    }
    const refused = await consumeRateLimit("deleteItem", "user:alice");
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfterSeconds).toBeGreaterThan(0);
    expect(refused.retryAfterSeconds).toBeLessThanOrEqual(60);

    // Move the window into the past: the next request starts a new one.
    await testDb.execute(sql`update action_rate_limits set window_start = now() - interval '2 minutes'`);
    expect((await consumeRateLimit("deleteItem", "user:alice")).allowed).toBe(true);
  });

  it("keeps separate counters per subject and per action", async () => {
    const { max } = RATE_LIMITS.signIn;
    for (let i = 0; i <= max; i++) await consumeRateLimit("signIn", "ip:1.1.1.1");
    expect((await consumeRateLimit("signIn", "ip:1.1.1.1")).allowed).toBe(false);
    expect((await consumeRateLimit("signIn", "ip:2.2.2.2")).allowed).toBe(true);
    expect((await consumeRateLimit("deleteItem", "ip:1.1.1.1")).allowed).toBe(true);
  });

  it("never lets parallel requests slip past the limit", async () => {
    const { max } = RATE_LIMITS.startAnalysis;
    const results = await Promise.all(
      Array.from({ length: max + 5 }, () => consumeRateLimit("startAnalysis", "user:bob")),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(max);
  });
});

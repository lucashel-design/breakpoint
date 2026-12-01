// Runs the real queries against an in-memory Postgres (PGlite) with the real
// migration, so ownership, quota and the chunk guard are tested for real.
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";

vi.mock("server-only", () => ({}));

const client = new PGlite();
const testDb = drizzle({ client, schema });
vi.mock("@/db", () => ({ db: testDb }));

const { analyses, user } = schema;
const repo = await import("./repository");

const migration = readFileSync("db/migrations/0000_init.sql", "utf8");
for (const statement of migration.split("--> statement-breakpoint")) await client.exec(statement);

async function newAnalysis(userId: string, values: Partial<typeof analyses.$inferInsert> = {}) {
  const [row] = await testDb
    .insert(analyses)
    .values({ userId, sourceName: "x.zip", chunksTotal: 3, ...values })
    .returning();
  return row;
}

beforeEach(async () => {
  await client.exec(`delete from "user";`);
  await testDb.insert(user).values([
    { id: "alice", name: "Alice", email: "a@x.dev", updatedAt: new Date() },
    { id: "bob", name: "Bob", email: "b@x.dev", updatedAt: new Date() },
  ]);
});

describe("repository", () => {
  it("never returns another user's analysis", async () => {
    const a = await newAnalysis("alice");
    expect(await repo.getOwnedAnalysis("alice", a.id)).not.toBeNull();
    expect(await repo.getOwnedAnalysis("bob", a.id)).toBeNull();
  });

  it("counts credits by mode for the current month only", async () => {
    await newAnalysis("alice", { chunksDone: 3, status: "ready" }); // 3 × 1
    await newAnalysis("alice", { mode: "deep", chunksDone: 2, chunksTotal: 2, status: "ready" }); // 2 × 20
    await newAnalysis("alice", { chunksDone: 3, status: "ready", createdAt: new Date("2020-01-01") });
    expect(await repo.creditsUsedThisMonth("alice")).toBe(43);
    expect(await repo.creditsLeft("alice")).toBe(0); // never negative
    expect(await repo.creditsLeft("bob")).toBe(20);
  });

  it("never counts more chunks than announced", async () => {
    const a = await newAnalysis("alice", { chunksTotal: 2 });
    const usage = { inputTokens: 10, outputTokens: 1 };
    expect(await repo.recordChunkDone(a.id, usage)).toBe(true);
    expect(await repo.recordChunkDone(a.id, usage)).toBe(true);
    expect(await repo.recordChunkDone(a.id, usage)).toBe(false);
    const after = await repo.getOwnedAnalysis("alice", a.id);
    expect(after).toMatchObject({ chunksDone: 2, inputTokens: 20, outputTokens: 2 });
  });

  it("allows one running analysis and closes abandoned ones", async () => {
    expect(await repo.hasRunningAnalysis("alice")).toBe(false);
    const old = await newAnalysis("alice", { createdAt: new Date(Date.now() - 60 * 60 * 1000) });
    expect(await repo.hasRunningAnalysis("alice")).toBe(false);
    expect((await repo.getOwnedAnalysis("alice", old.id))?.status).toBe("partial");
    await newAnalysis("alice");
    expect(await repo.hasRunningAnalysis("alice")).toBe(true);
  });

  it("ignores a duplicated problem in the same analysis", async () => {
    const a = await newAnalysis("alice");
    const p = {
      analysisId: a.id,
      fingerprint: "f1",
      category: "bug" as const,
      severity: "high" as const,
      detectedBy: "ai" as const,
      filePath: "a.ts",
      title: "t",
      explanation: "e",
      reason: "r",
      solution: "s",
    };
    await repo.insertProblems([p, p]);
    expect(await repo.getAnalysisProblems(a.id)).toHaveLength(1);
  });
});

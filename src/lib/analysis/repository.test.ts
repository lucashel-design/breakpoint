// Runs the real queries against an in-memory Postgres (PGlite) with the real
// migration, so ownership, quota and the chunk guard are tested for real.
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";

vi.mock("server-only", () => ({}));

const client = new PGlite();
const testDb = drizzle({ client, schema });
vi.mock("@/db", () => ({ db: testDb }));

const { analyses, creditUsage, problems, projects, user } = schema;
const repo = await import("./repository");

// Apply every migration in order, exactly as drizzle-kit would.
for (const file of readdirSync("db/migrations").filter((f) => f.endsWith(".sql")).sort()) {
  const migration = readFileSync(`db/migrations/${file}`, "utf8");
  for (const statement of migration.split("--> statement-breakpoint")) await client.exec(statement);
}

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

  it("counts credits from the ledger, for the current month only", async () => {
    await testDb.insert(creditUsage).values([
      { userId: "alice", credits: 1 },
      { userId: "alice", credits: 1 },
      { userId: "alice", credits: 1, createdAt: new Date("2020-01-01") },
    ]);
    expect(await repo.creditsUsedThisMonth("alice")).toBe(2);
    expect(await repo.creditsLeft("alice")).toBe(18);
    expect(await repo.creditsLeft("bob")).toBe(20);
  });

  it("charges each chunk by mode and never more chunks than announced", async () => {
    const a = await newAnalysis("alice", { chunksTotal: 2 });
    const usage = { inputTokens: 10, outputTokens: 1 };
    expect(await repo.recordChunkDone(a.id, usage)).toBe(true);
    expect(await repo.recordChunkDone(a.id, usage)).toBe(true);
    expect(await repo.recordChunkDone(a.id, usage)).toBe(false);
    expect(await repo.getOwnedAnalysis("alice", a.id)).toMatchObject({ chunksDone: 2, inputTokens: 20 });
    expect(await repo.creditsUsedThisMonth("alice")).toBe(2);

    const deep = await newAnalysis("alice", { mode: "deep", chunksTotal: 1 });
    await repo.recordChunkDone(deep.id, usage);
    expect(await repo.creditsUsedThisMonth("alice")).toBe(22);
    expect(await repo.creditsLeft("alice")).toBe(0); // never negative
  });

  it("merges the file fingerprints of every chunk (ADR 019)", async () => {
    const a = await newAnalysis("alice", { chunksTotal: 2 });
    const usage = { inputTokens: 1, outputTokens: 1 };
    await repo.recordChunkDone(a.id, usage, ["a.ts"], { "a.ts": "1".repeat(64) });
    await repo.recordChunkDone(a.id, usage, ["b.ts"], { "b.ts": "2".repeat(64) });
    expect((await repo.getOwnedAnalysis("alice", a.id))?.fileHashes).toEqual({
      "a.ts": "1".repeat(64),
      "b.ts": "2".repeat(64),
    });
  });

  it("does not give credits back when an analysis is deleted", async () => {
    const a = await newAnalysis("alice", { chunksTotal: 1 });
    await repo.recordChunkDone(a.id, { inputTokens: 1, outputTokens: 1 });
    expect(await repo.deleteOwnedAnalysis("alice", a.id)).toBe(true);
    expect(await repo.creditsUsedThisMonth("alice")).toBe(1);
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

  it("lists, creates and deletes only the owner's projects and analyses", async () => {
    const p1 = await repo.findOrCreateProject("alice", "Portfolio");
    expect(await repo.findOrCreateProject("alice", "Portfolio")).toBe(p1); // same name, same project
    const bobProject = await repo.findOrCreateProject("bob", "Portfolio");
    expect(bobProject).not.toBe(p1);

    await newAnalysis("alice", { projectId: p1, status: "ready" });
    await newAnalysis("alice", { status: "ready" }); // standalone
    await newAnalysis("bob", { status: "ready" });

    expect(await repo.listAnalyses("alice")).toHaveLength(2);
    expect(await repo.listAnalyses("alice", { projectId: p1 })).toHaveLength(1);
    expect(await repo.listAnalyses("alice", { standaloneOnly: true })).toHaveLength(1);
    const [project] = await repo.listProjects("alice");
    expect(project).toMatchObject({ name: "Portfolio", analysisCount: 1 });

    // Bob cannot delete Alice's project; Alice can, and its analyses go with it.
    expect(await repo.deleteOwnedProject("bob", p1)).toBe(false);
    expect(await repo.deleteOwnedProject("alice", p1)).toBe(true);
    expect(await repo.listAnalyses("alice")).toHaveLength(1);
    expect(await testDb.select().from(projects)).toHaveLength(1); // only Bob's
  });

  it("records analyzed file paths without duplicates", async () => {
    const a = await newAnalysis("alice", { chunksTotal: 2 });
    const usage = { inputTokens: 1, outputTokens: 1 };
    await repo.recordChunkDone(a.id, usage, ["a.ts", "package.json"]);
    await repo.recordChunkDone(a.id, usage, ["b.ts", "package.json"]);
    const after = await repo.getOwnedAnalysis("alice", a.id);
    expect([...(after?.analyzedFiles ?? [])].sort()).toEqual(["a.ts", "b.ts", "package.json"]);
  });

  it("finds the previous comparable analysis of the same project", async () => {
    const project = await repo.findOrCreateProject("alice", "P");
    const old = await newAnalysis("alice", { projectId: project, status: "ready", createdAt: new Date("2026-11-01") });
    await newAnalysis("alice", { projectId: project, status: "failed", createdAt: new Date("2026-11-15") });
    const now = await newAnalysis("alice", { projectId: project, status: "ready", createdAt: new Date("2026-12-01") });
    expect((await repo.getPreviousAnalysis("alice", project, now.createdAt))?.id).toBe(old.id);
    expect(await repo.getPreviousAnalysis("bob", project, now.createdAt)).toBeNull();
  });

  it("stores snippets encrypted and reads them back in clear (ADR 015)", async () => {
    const a = await newAnalysis("alice");
    const code = 'const key = "[REDACTED:openai]";';
    await repo.insertProblems([
      {
        analysisId: a.id,
        fingerprint: "f1",
        category: "secret",
        severity: "critical",
        detectedBy: "static",
        filePath: "a.ts",
        title: "t",
        explanation: "e",
        reason: "r",
        solution: "s",
        snippet: code,
      },
    ]);
    const [stored] = await testDb.select().from(problems);
    expect(stored.snippet).toMatch(/^enc:v1:/);
    expect(stored.snippet).not.toContain("const key");
    expect((await repo.getAnalysisProblems(a.id))[0].snippet).toBe(code);
  });

  it("records the six categories on new analyses only (ADR 016)", async () => {
    const a = await newAnalysis("alice");
    expect(a.checkedCategories).toEqual(["bug", "dependency", "secret", "integration", "build", "security"]);
  });

  it("stores attack scenarios encrypted too (ADR 016)", async () => {
    const a = await newAnalysis("alice");
    const scenario = "An anonymous visitor changes the id in the URL and reads another user's report.";
    await repo.insertProblems([
      {
        analysisId: a.id,
        fingerprint: "f2",
        category: "security",
        severity: "critical",
        detectedBy: "ai",
        filePath: "app/api/report/route.ts",
        title: "Report readable by anyone",
        explanation: "e",
        reason: "r",
        solution: "s",
        attackScenario: scenario,
      },
    ]);
    const [stored] = await testDb.select().from(problems);
    expect(stored.attackScenario).toMatch(/^enc:v1:/);
    expect((await repo.getAnalysisProblems(a.id))[0].attackScenario).toBe(scenario);
  });

  it("encrypts snippets stored before encryption existed, once", async () => {
    const a = await newAnalysis("alice");
    const legacy = {
      analysisId: a.id,
      category: "bug" as const,
      severity: "low" as const,
      detectedBy: "ai" as const,
      filePath: "a.ts",
      title: "t",
      explanation: "e",
      reason: "r",
      solution: "s",
    };
    // Written directly, like rows from before this change.
    await testDb.insert(problems).values([
      { ...legacy, fingerprint: "old", snippet: "console.log(1)" },
      { ...legacy, fingerprint: "none", snippet: null },
    ]);
    expect(await repo.encryptLegacySnippets()).toBe(1);
    expect(await repo.encryptLegacySnippets()).toBe(0);
    const read = await repo.getAnalysisProblems(a.id);
    expect(read.map((p) => p.snippet).sort()).toEqual(["console.log(1)", null].sort());
  });
});

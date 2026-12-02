import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNull, lt, max, notLike, sql } from "drizzle-orm";
import { db } from "@/db";
import { analyses, creditUsage, problems, projects } from "@/db/schema";
import { decryptSnippet, encryptSnippet } from "@/lib/crypto/snippets";
import { CREDITS_PER_CHUNK, MONTHLY_CREDITS } from "./credits";

// Data Access Layer for analyses. Every query is scoped by userId, so one
// user can never read or change another user's data, even through a bug in
// a page or action.

/** An analysis still "processing" after this long was abandoned. */
const STALE_AFTER_MS = 15 * 60 * 1000;

function startOfMonthUtc(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export async function creditsUsedThisMonth(userId: string): Promise<number> {
  const [row] = await db
    .select({ used: sql<number>`coalesce(sum(${creditUsage.credits}), 0)`.mapWith(Number) })
    .from(creditUsage)
    .where(and(eq(creditUsage.userId, userId), gte(creditUsage.createdAt, startOfMonthUtc())));
  return row?.used ?? 0;
}

export async function creditsLeft(userId: string): Promise<number> {
  return Math.max(0, MONTHLY_CREDITS - (await creditsUsedThisMonth(userId)));
}

/**
 * One analysis at a time per user. Analyses left "processing" for too long
 * (tab closed, network lost) are closed as "partial" first.
 */
export async function hasRunningAnalysis(userId: string): Promise<boolean> {
  const staleBefore = new Date(Date.now() - STALE_AFTER_MS);
  await db
    .update(analyses)
    .set({ status: "partial", completedAt: new Date() })
    .where(
      and(
        eq(analyses.userId, userId),
        eq(analyses.status, "processing"),
        lt(analyses.createdAt, staleBefore),
      ),
    );
  const running = await db
    .select({ id: analyses.id })
    .from(analyses)
    .where(and(eq(analyses.userId, userId), eq(analyses.status, "processing")))
    .limit(1);
  return running.length > 0;
}

export async function userOwnsProject(userId: string, projectId: string): Promise<boolean> {
  const rows = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1);
  return rows.length > 0;
}

export async function getOwnedAnalysis(userId: string, analysisId: string) {
  const [row] = await db
    .select()
    .from(analyses)
    .where(and(eq(analyses.id, analysisId), eq(analyses.userId, userId)))
    .limit(1);
  return row ?? null;
}

export type NewProblem = typeof problems.$inferInsert;

/**
 * Snippets and attack scenarios are encrypted here, the only place problems
 * are written (ADR 015, ADR 016).
 */
export async function insertProblems(rows: NewProblem[]): Promise<void> {
  if (rows.length === 0) return;
  const encrypted = rows.map((row) => ({
    ...row,
    snippet: row.snippet ? encryptSnippet(row.snippet, row.analysisId) : row.snippet,
    attackScenario: row.attackScenario ? encryptSnippet(row.attackScenario, row.analysisId) : row.attackScenario,
  }));
  // Same fingerprint twice in one analysis = same problem: keep the first.
  await db.insert(problems).values(encrypted).onConflictDoNothing();
}

/**
 * Counts one finished chunk. The WHERE clause makes it impossible to count
 * more chunks than announced, even with parallel or replayed requests.
 */
/** A Postgres text[] literal built from parameters (a JS array alone becomes a tuple). */
function textArray(values: string[]) {
  if (values.length === 0) return sql`'{}'::text[]`;
  return sql`ARRAY[${sql.join(
    values.map((v) => sql`${v}`),
    sql`, `,
  )}]::text[]`;
}

export async function recordChunkDone(
  analysisId: string,
  usage: { inputTokens: number; outputTokens: number },
  analyzedPaths: string[] = [],
  fileHashes: Record<string, string> = {},
): Promise<boolean> {
  // One atomic statement counts the chunk and returns who pays for it. (The
  // read-then-write window Breakpoint suspected in its own code, ADR 021, was
  // harmless: user and mode never change. This form simply needs one query less.)
  const [analysis] = await db
    .update(analyses)
    .set({
      chunksDone: sql`${analyses.chunksDone} + 1`,
      inputTokens: sql`${analyses.inputTokens} + ${usage.inputTokens}`,
      outputTokens: sql`${analyses.outputTokens} + ${usage.outputTokens}`,
      // Append this chunk's file paths, without duplicates (split files repeat).
      analyzedFiles: sql`array(select distinct unnest(${analyses.analyzedFiles} || ${textArray(analyzedPaths)}))`,
      // Merge this chunk's file fingerprints (ADR 019).
      fileHashes: sql`${analyses.fileHashes} || ${JSON.stringify(fileHashes)}::jsonb`,
    })
    .where(
      and(
        eq(analyses.id, analysisId),
        eq(analyses.status, "processing"),
        lt(analyses.chunksDone, analyses.chunksTotal),
      ),
    )
    .returning({ userId: analyses.userId, mode: analyses.mode });
  if (!analysis) return false;

  // The ledger row is what the quota counts (see credit_usage in the schema).
  await db.insert(creditUsage).values({
    userId: analysis.userId,
    credits: CREDITS_PER_CHUNK[analysis.mode],
  });
  return true;
}

/** Problems of one analysis, snippets decrypted. Callers check ownership first. */
export async function getAnalysisProblems(analysisId: string) {
  const rows = await db
    .select()
    .from(problems)
    .where(eq(problems.analysisId, analysisId))
    .orderBy(asc(problems.filePath), asc(problems.lineStart));
  return rows.map((row) => ({
    ...row,
    snippet: row.snippet ? decryptSnippet(row.snippet, row.analysisId) : row.snippet,
    attackScenario: row.attackScenario ? decryptSnippet(row.attackScenario, row.analysisId) : row.attackScenario,
  }));
}

/**
 * One-off upgrade (ADR 015): encrypts snippets stored before encryption
 * existed. Safe to run again: already encrypted rows are skipped.
 */
export async function encryptLegacySnippets(): Promise<number> {
  const legacy = await db
    .select({ id: problems.id, analysisId: problems.analysisId, snippet: problems.snippet })
    .from(problems)
    .where(notLike(problems.snippet, "enc:v1:%"));
  for (const row of legacy) {
    if (!row.snippet) continue;
    await db
      .update(problems)
      .set({ snippet: encryptSnippet(row.snippet, row.analysisId) })
      .where(eq(problems.id, row.id));
  }
  return legacy.length;
}

// ---------------------------------------------------------------------------
// History, projects and deletion (ADR 010)
// ---------------------------------------------------------------------------

export type AnalysisFilter = { projectId?: string; standaloneOnly?: boolean };

export async function listAnalyses(userId: string, filter: AnalysisFilter = {}) {
  const conditions = [eq(analyses.userId, userId)];
  if (filter.projectId) conditions.push(eq(analyses.projectId, filter.projectId));
  if (filter.standaloneOnly) conditions.push(isNull(analyses.projectId));

  return db
    .select({
      id: analyses.id,
      sourceName: analyses.sourceName,
      mode: analyses.mode,
      status: analyses.status,
      summary: analyses.summary,
      createdAt: analyses.createdAt,
      projectId: analyses.projectId,
      projectName: projects.name,
    })
    .from(analyses)
    .leftJoin(projects, eq(projects.id, analyses.projectId))
    .where(and(...conditions))
    .orderBy(desc(analyses.createdAt))
    .limit(100);
}

export async function listProjects(userId: string) {
  return db
    .select({
      id: projects.id,
      name: projects.name,
      createdAt: projects.createdAt,
      analysisCount: count(analyses.id),
      lastAnalysisAt: max(analyses.createdAt),
    })
    .from(projects)
    .leftJoin(analyses, eq(analyses.projectId, projects.id))
    .where(eq(projects.userId, userId))
    .groupBy(projects.id)
    .orderBy(desc(projects.createdAt));
}

export async function getOwnedProject(userId: string, projectId: string) {
  const [row] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1);
  return row ?? null;
}

/**
 * Returns the project with this name, creating it if needed. Names are unique
 * per user (database constraint), so the same name always maps to one project.
 */
export async function findOrCreateProject(userId: string, name: string) {
  const [created] = await db
    .insert(projects)
    .values({ userId, name })
    .onConflictDoNothing({ target: [projects.userId, projects.name] })
    .returning({ id: projects.id });
  if (created) return created.id;

  const [existing] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.userId, userId), eq(projects.name, name)))
    .limit(1);
  return existing.id;
}

/** Deletes only if the user owns it. Problems go with it (ON DELETE CASCADE). */
export async function deleteOwnedAnalysis(userId: string, analysisId: string): Promise<boolean> {
  const deleted = await db
    .delete(analyses)
    .where(and(eq(analyses.id, analysisId), eq(analyses.userId, userId)))
    .returning({ id: analyses.id });
  return deleted.length > 0;
}

/** Deletes a project with all its analyses and problems (cascade). */
export async function deleteOwnedProject(userId: string, projectId: string): Promise<boolean> {
  const deleted = await db
    .delete(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .returning({ id: projects.id });
  return deleted.length > 0;
}

// ---------------------------------------------------------------------------
// Comparison between analyses (ADR 011)
// ---------------------------------------------------------------------------

const COMPARABLE = ["ready", "partial"] as const;

/** The most recent comparable analysis of the same project before `before`. */
export async function getPreviousAnalysis(userId: string, projectId: string, before: Date) {
  const [row] = await db
    .select({ id: analyses.id, createdAt: analyses.createdAt, fileHashes: analyses.fileHashes })
    .from(analyses)
    .where(
      and(
        eq(analyses.userId, userId),
        eq(analyses.projectId, projectId),
        inArray(analyses.status, [...COMPARABLE]),
        lt(analyses.createdAt, before),
      ),
    )
    .orderBy(desc(analyses.createdAt))
    .limit(1);
  return row ?? null;
}

/** Light problem rows for comparison (no long texts), for several analyses at once. */
export async function getComparableProblems(analysisIds: string[]) {
  if (analysisIds.length === 0) return [];
  return db
    .select({
      id: problems.id,
      analysisId: problems.analysisId,
      fingerprint: problems.fingerprint,
      filePath: problems.filePath,
      category: problems.category,
      severity: problems.severity,
      title: problems.title,
      lineStart: problems.lineStart,
      lineEnd: problems.lineEnd,
    })
    .from(problems)
    .where(inArray(problems.analysisId, analysisIds));
}

/** Analyses of a project, oldest first, with what the comparison needs. */
export async function listProjectAnalysesForComparison(userId: string, projectId: string) {
  return db
    .select({
      id: analyses.id,
      status: analyses.status,
      analyzedFiles: analyses.analyzedFiles,
      fileHashes: analyses.fileHashes,
      createdAt: analyses.createdAt,
    })
    .from(analyses)
    .where(and(eq(analyses.userId, userId), eq(analyses.projectId, projectId)))
    .orderBy(asc(analyses.createdAt));
}

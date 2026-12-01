import "server-only";
import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { analyses, problems, projects } from "@/db/schema";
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
    .select({
      used: sql<number>`coalesce(sum(case when ${analyses.mode} = 'deep'
        then ${analyses.chunksDone} * ${CREDITS_PER_CHUNK.deep}
        else ${analyses.chunksDone} * ${CREDITS_PER_CHUNK.standard} end), 0)`.mapWith(Number),
    })
    .from(analyses)
    .where(and(eq(analyses.userId, userId), gte(analyses.createdAt, startOfMonthUtc())));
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

export async function insertProblems(rows: NewProblem[]): Promise<void> {
  if (rows.length === 0) return;
  // Same fingerprint twice in one analysis = same problem: keep the first.
  await db.insert(problems).values(rows).onConflictDoNothing();
}

/**
 * Counts one finished chunk. The WHERE clause makes it impossible to count
 * more chunks than announced, even with parallel or replayed requests.
 */
export async function recordChunkDone(
  analysisId: string,
  usage: { inputTokens: number; outputTokens: number },
): Promise<boolean> {
  const updated = await db
    .update(analyses)
    .set({
      chunksDone: sql`${analyses.chunksDone} + 1`,
      inputTokens: sql`${analyses.inputTokens} + ${usage.inputTokens}`,
      outputTokens: sql`${analyses.outputTokens} + ${usage.outputTokens}`,
    })
    .where(
      and(
        eq(analyses.id, analysisId),
        eq(analyses.status, "processing"),
        lt(analyses.chunksDone, analyses.chunksTotal),
      ),
    )
    .returning({ id: analyses.id });
  return updated.length > 0;
}

export async function getAnalysisProblems(analysisId: string) {
  return db
    .select()
    .from(problems)
    .where(eq(problems.analysisId, analysisId))
    .orderBy(asc(problems.filePath), asc(problems.lineStart));
}

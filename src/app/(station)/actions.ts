"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { analyses } from "@/db/schema";
import { getCurrentUser } from "@/lib/session";
import { maskSecrets } from "@/lib/secrets/mask";
import { isTestFile } from "@/lib/secrets/test-files";
import { AiAnalysisError, analyzeChunk } from "@/lib/analysis/ai";
import { creditsFor } from "@/lib/analysis/credits";
import { fingerprint } from "@/lib/analysis/fingerprint";
import {
  creditsLeft,
  deleteOwnedAnalysis,
  deleteOwnedProject,
  findOrCreateProject,
  getAnalysisProblems,
  getOwnedAnalysis,
  hasRunningAnalysis,
  insertProblems,
  recordChunkDone,
  userOwnsProject,
  type NewProblem,
} from "@/lib/analysis/repository";
import { summarize } from "@/lib/analysis/summary";
import { worstByFile, type Severity } from "@/lib/analysis/scan-map";
import { consumeRateLimit, rateLimitMessage, type RateLimitName } from "@/lib/rate-limit";
import {
  analyzeChunkSchema,
  LIMITS,
  startAnalysisSchema,
  type Chunk,
} from "@/lib/analysis/types";

// Server Actions are public endpoints: every one checks the session again and
// validates its input with Zod, whatever the UI already checked (ADR 008).

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** Counts the request against the user's limit (ADR 015); returns an error when over it. */
async function overLimit(name: RateLimitName, userId: string): Promise<string | null> {
  const { allowed, retryAfterSeconds } = await consumeRateLimit(name, `user:${userId}`);
  return allowed ? null : rateLimitMessage(retryAfterSeconds);
}

export async function startAnalysis(input: unknown): Promise<Result<{ analysisId: string }>> {
  const user = await getCurrentUser();
  const limited = await overLimit("startAnalysis", user.id);
  if (limited) return fail(limited);
  const parsed = startAnalysisSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid request.");
  const data = parsed.data;

  if (data.projectId && !(await userOwnsProject(user.id, data.projectId))) {
    return fail("Project not found.");
  }
  if (await hasRunningAnalysis(user.id)) {
    return fail("You already have an analysis running. Wait for it to finish.");
  }

  const needed = creditsFor(data.chunksTotal, data.mode);
  const left = await creditsLeft(user.id);
  if (needed > left) {
    return fail(`This analysis needs ${needed} credits and you have ${left} left this month.`);
  }

  const projectId =
    data.projectId ??
    (data.newProjectName ? await findOrCreateProject(user.id, data.newProjectName) : null);

  const [analysis] = await db
    .insert(analyses)
    .values({
      userId: user.id,
      projectId,
      sourceName: data.sourceName,
      mode: data.mode,
      languages: data.languages,
      chunksTotal: data.chunksTotal,
    })
    .returning({ id: analyses.id });

  // Secrets found in the browser become problems. Their snippets are masked
  // again here: the server never trusts what the browser sends.
  const secretRows: NewProblem[] = await Promise.all(
    data.secrets.map(async (s) => {
      const snippet = maskSecrets(s.snippet, s.filePath).masked;
      // In a test file it is most likely fake test data: still reported, as
      // "low" (ADR 021). Decided here, never by the browser.
      const inTest = isTestFile(s.filePath);
      return {
        analysisId: analysis.id,
        fingerprint: await fingerprint(s.filePath, `secret:${s.type}`, snippet),
        category: "secret" as const,
        severity: inTest ? ("low" as const) : s.severity,
        detectedBy: "static" as const,
        filePath: s.filePath,
        lineStart: s.line,
        lineEnd: s.line,
        title: inTest ? `${s.label} in a test file` : `${s.label} in the code`,
        explanation: inTest
          ? "A value that looks like a secret is written in this test file. Breakpoint masked it before analysis. It is probably fake test data."
          : "A secret value is written directly in this file. Breakpoint masked it before analysis.",
        reason: inTest
          ? "If it is a real secret, anyone with access to the repository can read and use it, like anywhere else."
          : "Anyone with access to the code (repository, build output or browser bundle) can read and use it.",
        solution: inTest
          ? "If it is real, revoke and rotate it. In tests, use values that are obviously fake (for example sk-test-0000) so scanners and readers can tell."
          : "Revoke and rotate this secret, move it to an environment variable, and make sure .env files are in .gitignore.",
        snippet,
      };
    }),
  );
  await insertProblems(secretRows);

  return { ok: true, data: { analysisId: analysis.id } };
}

function remask(chunk: Chunk): Chunk {
  const mask = (f: Chunk["files"][number]) => ({ ...f, content: maskSecrets(f.content, f.path).masked });
  return { files: chunk.files.map(mask), context: chunk.context.map(mask), map: chunk.map, mapComplete: chunk.mapComplete };
}

export async function analyzeChunkAction(
  input: unknown,
): Promise<Result<{ problemsFound: number; fileSeverities: Record<string, Severity> }>> {
  const user = await getCurrentUser();
  const limited = await overLimit("analyzeChunk", user.id);
  if (limited) return fail(limited);
  const parsed = analyzeChunkSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid chunk.");

  const { analysisId } = parsed.data;
  const chunk = remask(parsed.data.chunk);
  const size =
    [...chunk.files, ...chunk.context].reduce((n, f) => n + f.content.length, 0) +
    chunk.map.reduce((n, path) => n + path.length + 1, 0);
  if (size > LIMITS.maxChunkChars) return fail("Chunk too large.");

  const analysis = await getOwnedAnalysis(user.id, analysisId);
  if (!analysis || analysis.status !== "processing") return fail("Analysis not found.");
  if (analysis.chunksDone >= analysis.chunksTotal) return fail("All chunks were already analyzed.");

  try {
    const result = await analyzeChunk(chunk, analysis.mode);

    const rows: NewProblem[] = await Promise.all(
      result.problems.map(async (p) => ({
        analysisId,
        fingerprint: await fingerprint(p.file_path, p.category, p.snippet),
        category: p.category,
        severity: p.severity,
        detectedBy: "ai" as const,
        filePath: p.file_path,
        lineStart: p.line_start,
        lineEnd: p.line_end,
        title: p.title,
        explanation: p.explanation,
        reason: p.reason,
        solution: p.solution,
        // Masked again: the AI could have echoed something that looks secret.
        snippet: maskSecrets(p.snippet, p.file_path).masked.slice(0, 4000),
        // Only security problems carry an attack scenario (ADR 016).
        attackScenario:
          p.category === "security" && p.attack_scenario.trim()
            ? maskSecrets(p.attack_scenario.trim(), p.file_path).masked.slice(0, 4000)
            : null,
      })),
    );
    await insertProblems(rows);

    const paths = [...new Set([...chunk.files, ...chunk.context].map((f) => f.path))];
    // Keep only fingerprints of files that are really in this chunk (ADR 019).
    const inChunk = new Set(chunk.files.map((f) => f.path));
    const hashes = Object.fromEntries(Object.entries(parsed.data.fileHashes).filter(([path]) => inChunk.has(path)));
    const counted = await recordChunkDone(analysisId, result, paths, hashes);
    if (!counted) return fail("All chunks were already analyzed.");
    // The worst severity per file, for the live scan cube (ADR 020).
    return { ok: true, data: { problemsFound: rows.length, fileSeverities: worstByFile(rows) } };
  } catch (error) {
    const message =
      error instanceof AiAnalysisError ? error.message : "The AI service is unavailable. Try again in a few minutes.";
    if (!(error instanceof AiAnalysisError)) console.error("analyzeChunkAction failed", error);
    // Kept so the report can say why parts are missing (ADR 018).
    await db.update(analyses).set({ lastError: message.slice(0, 300) }).where(eq(analyses.id, analysisId));
    return fail(message);
  }
}

export async function finishAnalysis(
  analysisId: unknown,
): Promise<Result<{ status: "ready" | "partial" | "failed" }>> {
  const user = await getCurrentUser();
  if (typeof analysisId !== "string") return fail("Invalid request.");

  const analysis = await getOwnedAnalysis(user.id, analysisId);
  if (!analysis) return fail("Analysis not found.");
  if (analysis.status !== "processing") return { ok: true, data: { status: analysis.status as "ready" } };

  const status =
    analysis.chunksDone === analysis.chunksTotal
      ? "ready"
      : analysis.chunksDone === 0
        ? "failed"
        : "partial";
  const found = await getAnalysisProblems(analysisId);

  await db
    .update(analyses)
    .set({ status, summary: summarize(found, status), completedAt: new Date() })
    .where(eq(analyses.id, analysisId));

  return { ok: true, data: { status } };
}

// ---------------------------------------------------------------------------
// Deletion (ADR 010). The UI plays the "explosion" only after ok: true.
// ---------------------------------------------------------------------------

export async function deleteAnalysisAction(analysisId: unknown): Promise<Result<null>> {
  const user = await getCurrentUser();
  const limited = await overLimit("deleteItem", user.id);
  if (limited) return fail(limited);
  if (typeof analysisId !== "string") return fail("Invalid request.");
  const deleted = await deleteOwnedAnalysis(user.id, analysisId);
  return deleted ? { ok: true, data: null } : fail("Analysis not found.");
}

export async function deleteProjectAction(projectId: unknown): Promise<Result<null>> {
  const user = await getCurrentUser();
  const limited = await overLimit("deleteItem", user.id);
  if (limited) return fail(limited);
  if (typeof projectId !== "string") return fail("Invalid request.");
  const deleted = await deleteOwnedProject(user.id, projectId);
  return deleted ? { ok: true, data: null } : fail("Project not found.");
}

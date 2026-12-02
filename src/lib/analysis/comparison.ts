import "server-only";
import { analyzedFilesChecker, compareProblems, comparisonCounts, fileChangeChecker } from "./compare";
import {
  getComparableProblems,
  getOwnedAnalysis,
  getPreviousAnalysis,
  listProjectAnalysesForComparison,
} from "./repository";

export type ComparisonCounts = ReturnType<typeof comparisonCounts>;

/**
 * Report view: compares one analysis with the previous one of its project.
 * Returns null for standalone analyses or the first analysis of a project.
 */
export async function compareWithPrevious(userId: string, analysisId: string) {
  const current = await getOwnedAnalysis(userId, analysisId);
  if (!current?.projectId || current.status === "processing" || current.status === "failed") return null;

  const previous = await getPreviousAnalysis(userId, current.projectId, current.createdAt);
  if (!previous) return null;

  const rows = await getComparableProblems([previous.id, current.id]);
  const result = compareProblems(
    rows.filter((r) => r.analysisId === previous.id),
    rows.filter((r) => r.analysisId === current.id),
    analyzedFilesChecker(current.analyzedFiles, current.status),
    fileChangeChecker(previous.fileHashes, current.fileHashes),
  );
  return { previousAt: previous.createdAt, result, counts: comparisonCounts(result) };
}

/** Timeline view: counts for every analysis of a project versus the one before. */
export async function projectTimelineCounts(userId: string, projectId: string) {
  const list = await listProjectAnalysesForComparison(userId, projectId);
  const rows = await getComparableProblems(list.map((a) => a.id));
  const counts = new Map<string, ComparisonCounts>();

  let previous: (typeof list)[number] | null = null;
  for (const current of list) {
    if (current.status !== "ready" && current.status !== "partial") continue;
    if (previous) {
      const result = compareProblems(
        rows.filter((r) => r.analysisId === previous!.id),
        rows.filter((r) => r.analysisId === current.id),
        analyzedFilesChecker(current.analyzedFiles, current.status),
        fileChangeChecker(previous.fileHashes, current.fileHashes),
      );
      counts.set(current.id, comparisonCounts(result));
    }
    previous = current;
  }
  return counts;
}

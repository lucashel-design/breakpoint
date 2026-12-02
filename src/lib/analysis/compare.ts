// Compares the problems of two analyses of the same project (ADR 011, ADR 019).
// Pure function: no database, fully unit-tested.
//
// ADR 019: the AI is not deterministic. Run twice on the same code it can
// word, split or classify a problem differently, or skip one. So a problem
// only counts as "fixed" or "new" when its file actually changed; in an
// unchanged file the difference is the AI's, and it is reported apart.

export type ComparableProblem = {
  id: string;
  fingerprint: string;
  filePath: string;
  category: string;
  lineStart: number | null;
  lineEnd: number | null;
  /** Used by the "probable" level: two nearby problems must also talk about the same thing. */
  title: string;
};

export type Comparison<P extends ComparableProblem> = {
  /** Current problems also found last time: current id → previous problem. */
  persisting: Map<string, P>;
  /** Current problems that did not exist last time, in files that changed. */
  newIds: Set<string>;
  /** Current problems not reported last time, although their file did not change. */
  newlyDetectedIds: Set<string>;
  /** Previous problems that disappeared from files that changed. */
  fixed: P[];
  /** Previous problems not reported this time, although their file did not change. */
  notReported: P[];
  /** Previous problems in files that were not analyzed this time. */
  notChecked: P[];
};

/**
 * Whether a file changed between the two analyses: true, false, or null when
 * unknown (analyses made before file fingerprints existed).
 */
export type FileChanged = (filePath: string) => boolean | null;

export function fileChangeChecker(
  previous: Record<string, string> | null | undefined,
  current: Record<string, string> | null | undefined,
): FileChanged {
  return (path) => {
    const before = previous?.[path];
    const now = current?.[path];
    if (!before || !now) return null;
    return before !== now;
  };
}

/** How far a problem may move (in lines) and still count as the same one. */
export const LINE_TOLERANCE = 5;

/**
 * Same file and nearby lines, but the AI filed it under another category.
 * Larger than any line distance, so a same-category pair always wins.
 */
const CATEGORY_CHANGE_PENALTY = LINE_TOLERANCE + 1;

/** Minimum share of meaningful title words two problems must have in common. */
export const TITLE_SIMILARITY = 0.34;

const STOP_WORDS = new Set(
  "a an the is are was be has have not no never of to in on for with and or by from at as it its this that can may".split(" "),
);

function words(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .split(/[^a-z0-9_]+/)
      .filter((w) => w.length > 1 && !STOP_WORDS.has(w)),
  );
}

/** Jaccard similarity of the meaningful words of two titles (0..1). */
export function titleSimilarity(a: string, b: string): number {
  const wa = words(a);
  const wb = words(b);
  if (wa.size === 0 || wb.size === 0) return 0;
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared++;
  return shared / (wa.size + wb.size - shared);
}

/**
 * Distance between two problems in the same file, or null if they cannot be
 * the same problem. A different category is allowed (ADR 019: the AI may file
 * the same flaw as "security" once and "secret" the next time) but costs a
 * penalty, so a same-category pair always wins. The AI is not deterministic: the same problem may
 * come back with a slightly different snippet (so a different fingerprint) or a
 * shifted line range, hence this second, "probable" level of matching.
 */
function distance(a: ComparableProblem, b: ComparableProblem): number | null {
  if (a.filePath !== b.filePath) return null;
  const penalty = a.category === b.category ? 0 : CATEGORY_CHANGE_PENALTY;
  // Two different problems can sit a few lines apart in the same file (found
  // with a real report: "error never checked" vs "sandbox sender", same call).
  if (titleSimilarity(a.title, b.title) < TITLE_SIMILARITY) return null;
  if (a.lineStart === null || b.lineStart === null) {
    return a.lineStart === b.lineStart ? penalty : null;
  }
  const aEnd = a.lineEnd ?? a.lineStart;
  const bEnd = b.lineEnd ?? b.lineStart;
  // Gap between the two ranges (0 when they overlap).
  const gap = Math.max(0, Math.max(a.lineStart, b.lineStart) - Math.min(aEnd, bEnd));
  return gap <= LINE_TOLERANCE ? penalty + gap + Math.abs(a.lineStart - b.lineStart) / 1000 : null;
}

/**
 * @param wasAnalyzed tells whether a file was analyzed in the current run.
 * @param fileChanged tells whether a file changed since the previous run.
 */
export function compareProblems<P extends ComparableProblem>(
  previous: P[],
  current: P[],
  wasAnalyzed: (filePath: string) => boolean,
  fileChanged: FileChanged = () => null,
): Comparison<P> {
  const persisting = new Map<string, P>();
  const unmatchedPrev = new Set(previous);
  const unmatchedCurr = new Set(current);

  // 1 · Exact: same fingerprint.
  const byFingerprint = new Map<string, P>();
  for (const p of previous) if (!byFingerprint.has(p.fingerprint)) byFingerprint.set(p.fingerprint, p);
  for (const c of current) {
    const p = byFingerprint.get(c.fingerprint);
    if (p && unmatchedPrev.has(p)) {
      persisting.set(c.id, p);
      unmatchedPrev.delete(p);
      unmatchedCurr.delete(c);
    }
  }

  // 2 · Probable: same file, nearby lines, similar title. Closest pairs first,
  // each problem used at most once.
  const pairs: { c: P; p: P; d: number }[] = [];
  for (const c of unmatchedCurr) {
    for (const p of unmatchedPrev) {
      const d = distance(c, p);
      if (d !== null) pairs.push({ c, p, d });
    }
  }
  pairs.sort((x, y) => x.d - y.d);
  for (const { c, p } of pairs) {
    if (unmatchedCurr.has(c) && unmatchedPrev.has(p)) {
      persisting.set(c.id, p);
      unmatchedCurr.delete(c);
      unmatchedPrev.delete(p);
    }
  }

  // 3 · What is left. A difference only counts as a real change ("fixed",
  // "new") when the file changed, or when we cannot know (old analyses).
  const fixed: P[] = [];
  const notReported: P[] = [];
  const notChecked: P[] = [];
  for (const p of unmatchedPrev) {
    if (!wasAnalyzed(p.filePath)) notChecked.push(p);
    else if (fileChanged(p.filePath) === false) notReported.push(p);
    else fixed.push(p);
  }
  const newIds = new Set<string>();
  const newlyDetectedIds = new Set<string>();
  for (const c of unmatchedCurr) (fileChanged(c.filePath) === false ? newlyDetectedIds : newIds).add(c.id);

  return { persisting, newIds, newlyDetectedIds, fixed, notReported, notChecked };
}

export function comparisonCounts(c: Comparison<ComparableProblem>) {
  return {
    fixed: c.fixed.length,
    persisting: c.persisting.size,
    new: c.newIds.size,
    /** Differences caused by the AI, not by the code (ADR 019). */
    aiVariation: c.newlyDetectedIds.size + c.notReported.length,
    notChecked: c.notChecked.length,
  };
}

/**
 * Analyses created before analyzed_files existed have an empty list. For those,
 * a finished ("ready") analysis is assumed to have covered every file.
 */
export function analyzedFilesChecker(analyzedFiles: string[], status: string) {
  if (analyzedFiles.length === 0) return () => status === "ready";
  const set = new Set(analyzedFiles);
  return (path: string) => set.has(path);
}

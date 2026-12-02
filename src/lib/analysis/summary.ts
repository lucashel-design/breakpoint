type Severity = "critical" | "high" | "medium" | "low";

const ORDER: Severity[] = ["critical", "high", "medium", "low"];

/** One-line summary built from the counts: no extra AI call needed. */
export function summarize(
  problems: { severity: Severity; filePath: string }[],
  status: "ready" | "partial" | "failed" = "ready",
): string {
  // A failed analysis checked nothing: never call it clean (ADR 018).
  if (status === "failed") return "Analysis failed.";
  if (problems.length === 0) return status === "partial" ? "No problems found in the analyzed parts." : "No problems found.";
  const counts = ORDER.map((s) => [s, problems.filter((p) => p.severity === s).length] as const)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${n} ${s}`);
  const files = new Set(problems.map((p) => p.filePath)).size;
  const total = problems.length;
  return `${total} problem${total > 1 ? "s" : ""} (${counts.join(", ")}) in ${files} file${files > 1 ? "s" : ""}.`;
}

export function severityRank(severity: Severity): number {
  return ORDER.indexOf(severity);
}

import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/session";
import { getAnalysisProblems, getOwnedAnalysis, getOwnedProject } from "@/lib/analysis/repository";
import { severityRank } from "@/lib/analysis/summary";
import { compareWithPrevious } from "@/lib/analysis/comparison";
import { ComparisonBadges } from "@/components/hud/ComparisonBadges";
import { DeleteButton } from "@/components/hud/DeleteButton";
import { HudPanel } from "@/components/hud/HudPanel";
import { SeverityChip, type Severity } from "@/components/hud/SeverityChip";
import { categoryLabel } from "@/components/hud/categories";
import { deleteAnalysisAction } from "../../actions";

export const metadata = { title: "Report · Breakpoint" };

const SEVERITIES: Severity[] = ["critical", "high", "medium", "low"];
const date = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" });

export default function ReportPage({ params }: PageProps<"/analyses/[id]">) {
  return (
    <Suspense fallback={<p className="hud text-muted">Loading report…</p>}>
      <Report params={params} />
    </Suspense>
  );
}

async function Report({ params }: { params: PageProps<"/analyses/[id]">["params"] }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  const analysis = await getOwnedAnalysis(user.id, id); // scoped to the owner
  if (!analysis) notFound();
  const project = analysis.projectId ? await getOwnedProject(user.id, analysis.projectId) : null;

  const found = (await getAnalysisProblems(id)).sort(
    (a, b) => severityRank(a.severity) - severityRank(b.severity),
  );
  const comparison = await compareWithPrevious(user.id, analysis.id);
  const counts = SEVERITIES.map((s) => [s, found.filter((p) => p.severity === s).length] as const);
  const files = new Set(found.map((p) => p.filePath)).size;
  // ADR 018: a failed analysis checked nothing, a partial one only some parts.
  const failed = analysis.status === "failed";
  const partial = analysis.status === "partial";

  return (
    <HudPanel aria-labelledby="report-title" className="flex flex-col gap-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <p className="hud text-muted">
            {project ? (
              <Link href={`/projects/${project.id}`} className="hover:text-glow">
                {project.name}
              </Link>
            ) : (
              "Standalone"
            )}{" "}
            · {analysis.sourceName} · {analysis.mode} · {analysis.status} · {date.format(analysis.createdAt)}
          </p>
          <h1 id="report-title" className="text-4xl font-light tracking-[-0.02em]">
            {failed
              ? "Analysis failed"
              : found.length === 0
                ? partial
                  ? "No problems in the analyzed parts"
                  : "No problems found"
                : `${found.length} problem${found.length > 1 ? "s" : ""} in ${files} file${files > 1 ? "s" : ""}`}
          </h1>
          {failed && (
            <p role="alert" className="max-w-2xl text-critical">
              No part of the project could be analyzed, so nothing was checked.{" "}
              {analysis.lastError ?? "The AI service did not answer."} No credits were used.
            </p>
          )}
          {partial && (
            <p role="alert" className="max-w-2xl text-medium">
              Only {analysis.chunksDone} of {analysis.chunksTotal} parts were analyzed; the rest was not checked.
              {analysis.lastError ? ` ${analysis.lastError}` : ""}
            </p>
          )}
        </div>
        <DeleteButton
          module="archive"
          action={deleteAnalysisAction}
          id={analysis.id}
          what="this report"
          detail="Credits already used are not returned."
          redirectTo={project ? `/projects/${project.id}` : "/archive"}
        />
      </header>

      {comparison && (
        <div className="flex flex-col gap-2 border-y border-line py-4">
          <p className="hud text-muted">Since {date.format(comparison.previousAt)}</p>
          <ComparisonBadges counts={comparison.counts} size="lg" />
        </div>
      )}

      {found.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {counts.map(([severity, count]) => (
            <SeverityChip key={severity} severity={severity} count={count} />
          ))}
        </div>
      )}

      {/* Every category that was checked, even with zero problems (ADR 016).
          Hidden when nothing was checked (ADR 018). */}
      {!failed && (
        <div className="flex flex-col gap-3">
          <p className="hud text-muted">
            {partial ? `Checked in ${analysis.chunksDone} of ${analysis.chunksTotal} parts` : "Checked"}
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {analysis.checkedCategories.map((category) => {
              const n = found.filter((p) => p.category === category).length;
              return (
                <li key={category} className="hud flex items-center gap-2">
                  <span aria-hidden className={n > 0 ? "text-high" : "text-glow"}>
                    {n > 0 ? "●" : "✓"}
                  </span>
                  <span className={n > 0 ? "text-text" : "text-muted"}>
                    {categoryLabel(category)} · {n}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <ol className="flex flex-col gap-4">
        {found.map((p) => (
          <li key={p.id} className="flex flex-col gap-4 border border-line p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-3">
              <SeverityChip severity={p.severity} />
              {comparison &&
                (comparison.result.newIds.has(p.id) ? (
                  <span className="hud border border-high px-2 py-0.5 text-high">▲ New</span>
                ) : comparison.result.newlyDetectedIds.has(p.id) ? (
                  // ADR 019: the file did not change, so this is not new code.
                  <span
                    className="hud border border-line px-2 py-0.5 text-muted"
                    title="The file did not change since last time: this problem was already there, the AI reports it now."
                  >
                    ◇ Newly detected
                  </span>
                ) : (
                  <span className="hud border border-line px-2 py-0.5 text-muted">● Still there</span>
                ))}
              <span className="hud text-muted">
                {categoryLabel(p.category)} · {p.filePath}
                {p.lineStart ? `:${p.lineStart}` : ""}
              </span>
            </div>
            <h2 className="text-xl font-medium">{p.title}</h2>
            {p.snippet && (
              <pre className="overflow-x-auto border border-line bg-void/80 p-4 font-mono text-[13px] leading-relaxed text-ice">
                <code>{p.snippet}</code>
              </pre>
            )}
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[10rem_1fr]">
              <dt className="hud pt-1 text-muted">What it does</dt>
              <dd>{p.explanation}</dd>
              <dt className="hud pt-1 text-muted">{p.category === "security" || p.category === "secret" ? "Why it is unsafe" : "Why it breaks"}</dt>
              <dd>{p.reason}</dd>
              {p.attackScenario && (
                <>
                  <dt className="hud pt-1 text-critical">How it is attacked</dt>
                  <dd className="border-l-2 border-critical/60 pl-4">{p.attackScenario}</dd>
                </>
              )}
              <dt className="hud pt-1 text-muted">How to fix</dt>
              <dd className="whitespace-pre-wrap">{p.solution}</dd>
            </dl>
          </li>
        ))}
      </ol>

      {comparison && comparison.result.fixed.length > 0 && (
        <details className="border border-glow/40 p-5">
          <summary className="hud cursor-pointer text-glow">
            ✓ Fixed since last time ({comparison.result.fixed.length})
          </summary>
          <ul className="mt-4 flex flex-col gap-2">
            {comparison.result.fixed.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3">
                <SeverityChip severity={p.severity} />
                <span className="line-through decoration-muted">{p.title}</span>
                <span className="hud text-muted">{p.filePath}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {comparison && comparison.result.notReported.length > 0 && (
        <details className="border border-line p-5">
          <summary className="hud cursor-pointer text-muted">
            ≈ Not reported this time ({comparison.result.notReported.length})
          </summary>
          <p className="mt-3 max-w-2xl text-sm text-muted">
            These files did not change, so these problems are most likely still there. The AI does not always report
            the same things twice; they are not counted as fixed.
          </p>
          <ul className="mt-4 flex flex-col gap-2">
            {comparison.result.notReported.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3">
                <SeverityChip severity={p.severity} />
                <span>{p.title}</span>
                <span className="hud text-muted">{p.filePath}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {comparison && comparison.result.notChecked.length > 0 && (
        <p className="text-sm text-muted">
          {comparison.result.notChecked.length} earlier problem
          {comparison.result.notChecked.length > 1 ? "s are" : " is"} in files not analyzed this time, so they are
          not counted as fixed.
        </p>
      )}
    </HudPanel>
  );
}

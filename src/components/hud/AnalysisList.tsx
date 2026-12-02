import Link from "next/link";
import type { ComparisonCounts } from "@/lib/analysis/comparison";
import { ComparisonBadges } from "./ComparisonBadges";

type Row = {
  id: string;
  sourceName: string;
  mode: "standard" | "deep";
  status: "processing" | "ready" | "partial" | "failed";
  summary: string | null;
  createdAt: Date;
  projectName?: string | null;
};

const STATUS_STYLE: Record<Row["status"], string> = {
  ready: "text-glow",
  processing: "text-muted",
  partial: "text-medium",
  failed: "text-critical",
};

const date = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function AnalysisList({
  rows,
  showProject = true,
  comparisons,
}: {
  rows: Row[];
  showProject?: boolean;
  /** Timeline: changes versus the previous analysis of the project. */
  comparisons?: Map<string, ComparisonCounts>;
}) {
  if (rows.length === 0) {
    return <p className="text-muted">No analyses yet.</p>;
  }
  return (
    <ol className="flex flex-col gap-3">
      {rows.map((a) => (
        <li key={a.id}>
          <Link
            href={`/analyses/${a.id}`}
            className="glow-edge flex flex-col gap-2 bg-panel/70 p-5 transition-colors hover:bg-blue/10 sm:flex-row sm:items-center sm:gap-6"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate font-mono text-sm">{a.sourceName}</span>
              <span className="text-muted">{a.summary ?? "In progress…"}</span>
              {comparisons?.get(a.id) && <ComparisonBadges counts={comparisons.get(a.id)!} />}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {showProject && (
                <span className="hud border border-line px-2 py-1 text-muted">{a.projectName ?? "Standalone"}</span>
              )}
              <span className="hud text-muted">{a.mode}</span>
              <span className={`hud ${STATUS_STYLE[a.status]}`}>{a.status}</span>
              <time className="hud text-muted" dateTime={a.createdAt.toISOString()}>
                {date.format(a.createdAt)}
              </time>
            </div>
          </Link>
        </li>
      ))}
    </ol>
  );
}

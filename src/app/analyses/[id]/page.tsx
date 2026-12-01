import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/session";
import { getAnalysisProblems, getOwnedAnalysis } from "@/lib/analysis/repository";
import { severityRank } from "@/lib/analysis/summary";

export const metadata = { title: "Report · Breakpoint" };

// Temporary report page: the real design comes in a later step.
export default function AnalysisPage({ params }: PageProps<"/analyses/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-24">
      <Link href="/dashboard" className="text-sm opacity-60 hover:opacity-100">
        ← Dashboard
      </Link>
      <Suspense fallback={<p className="opacity-60">Loading report…</p>}>
        <Report params={params} />
      </Suspense>
    </main>
  );
}

const SEVERITY_STYLE = {
  critical: "bg-red-600 text-white",
  high: "bg-orange-500 text-white",
  medium: "bg-yellow-400 text-black",
  low: "bg-foreground/10",
} as const;

async function Report({ params }: { params: PageProps<"/analyses/[id]">["params"] }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  const analysis = await getOwnedAnalysis(user.id, id); // scoped to the owner
  if (!analysis) notFound();

  const found = (await getAnalysisProblems(id)).sort(
    (a, b) => severityRank(a.severity) - severityRank(b.severity),
  );

  return (
    <>
      <header className="flex flex-col gap-2">
        <p className="font-mono text-sm opacity-60">
          {analysis.sourceName} · {analysis.mode} · {analysis.status}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {analysis.summary ?? "Analysis in progress…"}
        </h1>
        {analysis.status === "partial" && (
          <p className="text-sm opacity-70">
            Only {analysis.chunksDone} of {analysis.chunksTotal} parts were analyzed.
          </p>
        )}
      </header>

      <ol className="flex flex-col gap-4">
        {found.map((p) => (
          <li key={p.id} className="flex flex-col gap-3 rounded-2xl border border-foreground/15 p-5">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SEVERITY_STYLE[p.severity]}`}>
                {p.severity}
              </span>
              <span className="opacity-70">{p.category}</span>
              <span className="font-mono opacity-60">
                {p.filePath}
                {p.lineStart ? `:${p.lineStart}` : ""}
              </span>
            </div>
            <h2 className="text-lg font-semibold">{p.title}</h2>
            {p.snippet && (
              <pre className="overflow-x-auto rounded-lg bg-foreground/5 p-3 text-xs">
                <code>{p.snippet}</code>
              </pre>
            )}
            <dl className="flex flex-col gap-2 text-sm">
              <div>
                <dt className="font-medium">What it does</dt>
                <dd className="opacity-80">{p.explanation}</dd>
              </div>
              <div>
                <dt className="font-medium">Why it may break</dt>
                <dd className="opacity-80">{p.reason}</dd>
              </div>
              <div>
                <dt className="font-medium">How to fix</dt>
                <dd className="whitespace-pre-wrap opacity-80">{p.solution}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ol>
    </>
  );
}

"use client";

import { useMemo, useState } from "react";
import { buildChunks } from "@/lib/analysis/chunks";
import { creditsFor } from "@/lib/analysis/credits";
import type { PreparedProject, SkipReason } from "@/lib/prepare/prepare";
import { MODEL_PRICES, type AnalysisMode } from "@/lib/pricing";
import { useRunAnalysis } from "./useRunAnalysis";

const SKIP_TEXT: Record<SkipReason, string> = {
  "ignored-folder": "in ignored folders (node_modules, .git, build…)",
  "unsupported-type": "not JavaScript, TypeScript or Python",
  "too-large": "larger than 300 KB",
  binary: "binary",
  "limit-reached": "over the upload limits",
};

const MODE_TEXT: Record<AnalysisMode, string> = {
  standard: "Standard: fast, finds the most common problems",
  deep: "Deep: slower and more thorough",
};

type Props = {
  sourceName: string;
  result: PreparedProject;
  onReset: () => void;
};

export function PrepareSummary({ sourceName, result, onReset }: Props) {
  const [mode, setMode] = useState<AnalysisMode>("standard");
  const { state, run } = useRunAnalysis();
  const chunkCount = useMemo(() => buildChunks(result).length, [result]);
  const skippedEntries = (Object.entries(result.skipped) as [SkipReason, number][]).filter(
    ([, count]) => count > 0,
  );

  return (
    <section aria-labelledby="summary-title" className="flex flex-col gap-6">
      <div>
        <p className="font-mono text-sm opacity-60">{sourceName}</p>
        <h2 id="summary-title" className="text-xl font-semibold">
          Ready to analyze
        </h2>
      </div>

      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Files" value={result.files.length} />
        <Stat label="Languages" value={result.languages.join(", ") || "—"} />
        <Stat label="Secrets masked" value={result.secrets.length} />
        <Stat label="Credits needed" value={creditsFor(chunkCount, mode)} />
      </dl>

      <fieldset className="rounded-xl border border-foreground/15 p-4 text-sm">
        <legend className="px-1 font-medium">Analysis mode</legend>
        <div className="mt-2 flex flex-col gap-2">
          {(["standard", "deep"] as const).map((m) => (
            <label key={m} className="flex items-center gap-3">
              <input
                type="radio"
                name="mode"
                value={m}
                checked={mode === m}
                onChange={() => setMode(m)}
              />
              <span>
                {MODE_TEXT[m]} <span className="opacity-60">({MODEL_PRICES[m].model})</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {result.secrets.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="font-medium">Secrets found (already masked)</h3>
          <ul className="flex flex-col gap-3">
            {result.secrets.map((s, i) => (
              <li key={`${s.filePath}:${s.line}:${i}`} className="rounded-xl border border-foreground/15 p-4">
                <p className="text-sm">
                  <span className="font-medium">{s.label}</span>{" "}
                  <span className="opacity-60">
                    · {s.filePath}:{s.line} · {s.severity}
                  </span>
                </p>
                <pre className="mt-2 overflow-x-auto rounded-lg bg-foreground/5 p-3 text-xs">
                  <code>{s.snippet}</code>
                </pre>
              </li>
            ))}
          </ul>
        </div>
      )}

      {skippedEntries.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer opacity-80">What was left out</summary>
          <ul className="mt-2 flex flex-col gap-1 opacity-70">
            {skippedEntries.map(([reason, count]) => (
              <li key={reason}>
                {count} file{count > 1 ? "s" : ""} {SKIP_TEXT[reason]}
              </li>
            ))}
            {result.skippedPaths.slice(0, 20).map(({ path, reason }) => (
              <li key={path} className="font-mono text-xs">
                {path} ({reason})
              </li>
            ))}
          </ul>
        </details>
      )}

      {state.status === "running" && (
        <div role="status" aria-live="polite" className="flex flex-col gap-2">
          <p>
            Analyzing part {Math.min(state.done + 1, state.total)} of {state.total}… ·{" "}
            {state.problems} problem{state.problems === 1 ? "" : "s"} so far
          </p>
          <progress className="w-full" value={state.done} max={state.total} />
          <p className="text-sm opacity-60">Keep this tab open until it finishes.</p>
        </div>
      )}
      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => run(sourceName, result, mode)}
          disabled={state.status === "running" || result.files.length === 0}
          className="rounded-full bg-foreground px-5 py-2 text-background disabled:opacity-50"
        >
          {state.status === "running" ? "Analyzing…" : "Analyze"}
        </button>
        <button
          type="button"
          onClick={onReset}
          disabled={state.status === "running"}
          className="rounded-full border border-current px-5 py-2 disabled:opacity-50"
        >
          Choose another
        </button>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-foreground/15 p-4">
      <dt className="text-sm opacity-60">{label}</dt>
      <dd className="mt-1 text-lg font-semibold">{value}</dd>
    </div>
  );
}

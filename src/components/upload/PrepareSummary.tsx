"use client";

import { useMemo, useState } from "react";
import { buildChunks } from "@/lib/analysis/chunks";
import { creditsFor } from "@/lib/analysis/credits";
import type { PreparedProject, SkipReason } from "@/lib/prepare/prepare";
import { MODEL_PRICES, type AnalysisMode } from "@/lib/pricing";
import { HudButton } from "@/components/hud/HudButton";
import { HudPanel } from "@/components/hud/HudPanel";
import { ProjectChoice, type ProjectTarget } from "./ProjectChoice";
import { ScanGrid } from "./ScanGrid";
import { useRunAnalysis, type RunState } from "./useRunAnalysis";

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
  projects: { id: string; name: string }[];
  initialTarget: ProjectTarget;
  onReset: () => void;
};

export function PrepareSummary({ sourceName, result, projects, initialTarget, onReset }: Props) {
  const [mode, setMode] = useState<AnalysisMode>("standard");
  const [target, setTarget] = useState<ProjectTarget>(initialTarget);
  const { state, run } = useRunAnalysis();
  const chunkCount = useMemo(() => buildChunks(result).length, [result]);
  const running = state.status === "running";
  const missingName = target.kind === "new" && target.name.trim() === "";
  const skippedEntries = (Object.entries(result.skipped) as [SkipReason, number][]).filter(
    ([, count]) => count > 0,
  );

  // During the run the panel shrinks to a progress card, so the Scan Bay
  // cube beside it can show the files being analyzed (ADR 020).
  if (state.status === "running") return <RunningCard sourceName={sourceName} state={state} />;

  return (
    <HudPanel aria-labelledby="summary-title" className="flex flex-col gap-8">
      <div>
        <p className="font-mono text-sm text-muted">{sourceName}</p>
        <h2 id="summary-title" className="mt-1 text-3xl font-light">
          Ready to analyze
        </h2>
      </div>

      <dl className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
        <Stat label="Files" value={result.files.length} />
        <Stat label="Languages" value={result.languages.join(", ") || "—"} />
        <Stat label="Secrets masked" value={result.secrets.length} alert={result.secrets.length > 0} />
        <Stat label="Credits needed" value={creditsFor(chunkCount, mode)} />
      </dl>

      <div className="grid gap-6 sm:grid-cols-2">
        <fieldset disabled={running} className="flex flex-col gap-3">
          <legend className="hud mb-3 text-muted">Analysis mode</legend>
          {(["standard", "deep"] as const).map((m) => (
            <label key={m} className="flex items-center gap-3">
              <input
                type="radio"
                name="mode"
                value={m}
                checked={mode === m}
                onChange={() => setMode(m)}
                className="accent-blue"
              />
              <span>
                {MODE_TEXT[m]} <span className="text-muted">({MODEL_PRICES[m].model})</span>
              </span>
            </label>
          ))}
        </fieldset>
        <ProjectChoice projects={projects} value={target} onChange={setTarget} disabled={running} />
      </div>

      {result.secrets.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="hud text-muted">Secrets found · already masked</h3>
          <ul className="flex flex-col gap-3">
            {result.secrets.map((s, i) => (
              <li key={`${s.filePath}:${s.line}:${i}`} className="border border-line p-4">
                <p className="text-sm">
                  <span className="text-critical">{s.label}</span>{" "}
                  <span className="font-mono text-muted">
                    {s.filePath}:{s.line}
                  </span>
                </p>
                <pre className="mt-2 overflow-x-auto bg-void/80 p-3 font-mono text-xs text-ice">
                  <code>{s.snippet}</code>
                </pre>
              </li>
            ))}
          </ul>
        </div>
      )}

      {skippedEntries.length > 0 && (
        <details className="text-sm">
          <summary className="hud cursor-pointer text-muted">What was left out</summary>
          <ul className="mt-3 flex flex-col gap-1 text-muted">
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

      {state.status === "error" && (
        <p role="alert" className="text-critical">
          {state.message}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <HudButton
          variant="primary"
          onClick={() => run(sourceName, result, mode, target)}
          disabled={running || result.files.length === 0 || missingName}
        >
          {running ? "Analyzing…" : "Analyze project"}
        </HudButton>
        <HudButton onClick={onReset} disabled={running}>
          Choose another
        </HudButton>
      </div>
    </HudPanel>
  );
}

function RunningCard({
  sourceName,
  state,
}: {
  sourceName: string;
  state: Extract<RunState, { status: "running" }>;
}) {
  const finished = state.done === state.total;
  return (
    <HudPanel aria-labelledby="running-title" className="flex w-full max-w-md flex-col gap-6 self-start">
      <div>
        <p className="font-mono text-sm text-muted">{sourceName}</p>
        <h2 id="running-title" className="mt-1 text-3xl font-light">
          {finished ? "Analysis complete" : "Analyzing"}
        </h2>
      </div>
      <div role="status" aria-live="polite" className="flex flex-col gap-3">
        <p className="hud text-glow">
          {finished
            ? `${state.total} fragment${state.total === 1 ? "" : "s"} · opening the report`
            : `Fragment ${String(Math.min(state.done + 1, state.total)).padStart(2, "0")}/${String(state.total).padStart(2, "0")} · analyzing`}{" "}
          · {state.problems} problem{state.problems === 1 ? "" : "s"}
          {finished ? "" : " so far"}
        </p>
        <div className="h-1.5 bg-line" aria-hidden>
          <div
            className="h-full bg-glow shadow-[0_0_12px_#6fb2ff] transition-[width] duration-500"
            style={{ width: `${(state.done / state.total) * 100}%` }}
          />
        </div>
      </div>
      <ScanGrid />
      <ul aria-hidden className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <li><span className="mr-1.5 inline-block size-2 bg-glow" />scanning</li>
        <li><span className="mr-1.5 inline-block size-2 bg-blue" />no problems</li>
        <li><span className="mr-1.5 inline-block size-2 bg-critical" />critical</li>
        <li><span className="mr-1.5 inline-block size-2 bg-high" />high</li>
        <li><span className="mr-1.5 inline-block size-2 bg-medium" />medium</li>
        <li><span className="mr-1.5 inline-block size-2 bg-low" />low</li>
      </ul>
      {!finished && <p className="text-sm text-muted">Keep this tab open until it finishes.</p>}
    </HudPanel>
  );
}

function Stat({ label, value, alert = false }: { label: string; value: string | number; alert?: boolean }) {
  return (
    <div className="flex flex-col gap-2 bg-panel p-5">
      <dt className="hud text-muted">{label}</dt>
      <dd className={`font-mono text-xl ${alert ? "text-critical" : "text-glow"}`}>{value}</dd>
    </div>
  );
}

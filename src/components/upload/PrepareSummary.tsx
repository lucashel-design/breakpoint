"use client";

import type { PreparedProject, SkipReason } from "@/lib/prepare/prepare";
import { estimateCostUsd, formatUsd, MODEL_PRICES } from "@/lib/pricing";

const SKIP_TEXT: Record<SkipReason, string> = {
  "ignored-folder": "in ignored folders (node_modules, .git, build…)",
  "unsupported-type": "not JavaScript, TypeScript or Python",
  "too-large": "larger than 300 KB",
  binary: "binary",
  "limit-reached": "over the upload limits",
};

type Props = {
  sourceName: string;
  result: PreparedProject;
  onReset: () => void;
};

export function PrepareSummary({ sourceName, result, onReset }: Props) {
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
        <Stat label="Tokens (est.)" value={result.estimatedTokens.toLocaleString("en")} />
      </dl>

      <div className="rounded-xl border border-foreground/15 p-4 text-sm">
        <p className="font-medium">Estimated cost</p>
        <ul className="mt-2 flex flex-col gap-1 opacity-80">
          {(["standard", "deep"] as const).map((mode) => (
            <li key={mode}>
              {mode === "standard" ? "Standard" : "Deep"} ({MODEL_PRICES[mode].model}):{" "}
              {formatUsd(estimateCostUsd(result.estimatedTokens, mode))}
            </li>
          ))}
        </ul>
      </div>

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

      <div className="flex gap-3">
        <button
          type="button"
          disabled
          title="Next step: sending chunks to the AI"
          className="rounded-full bg-foreground px-5 py-2 text-background opacity-50"
        >
          Analyze (coming soon)
        </button>
        <button type="button" onClick={onReset} className="rounded-full border border-current px-5 py-2">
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

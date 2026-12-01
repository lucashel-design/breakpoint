// Prices per million tokens, checked on 2026-12-01 (ADR 001).
// Used only for the estimate shown before an analysis starts.

export type AnalysisMode = "standard" | "deep";

export const MODEL_PRICES: Record<AnalysisMode, { model: string; input: number; output: number }> = {
  standard: { model: "Claude Haiku 5.5", input: 0.1, output: 0.5 },
  deep: { model: "Claude Sonnet 5.5", input: 2, output: 10 },
};

/** Reports are much shorter than the code: assume output ≈ 10% of input. */
const OUTPUT_RATIO = 0.1;

export function estimateCostUsd(inputTokens: number, mode: AnalysisMode): number {
  const price = MODEL_PRICES[mode];
  const output = inputTokens * OUTPUT_RATIO;
  return (inputTokens * price.input + output * price.output) / 1_000_000;
}

export function formatUsd(value: number): string {
  if (value < 0.01) return "< $0.01";
  return `$${value.toFixed(2)}`;
}

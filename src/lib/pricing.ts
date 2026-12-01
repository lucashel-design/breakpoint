// Prices per million tokens, checked on 2026-12-01 (ADR 001).
// Kept here so cost decisions (ADR 001, ADR 008) live next to the model names.

export type AnalysisMode = "standard" | "deep";

export const MODEL_PRICES: Record<AnalysisMode, { model: string; input: number; output: number }> = {
  standard: { model: "Claude Haiku 5.5", input: 0.1, output: 0.5 },
  deep: { model: "Claude Sonnet 5.5", input: 2, output: 10 },
};

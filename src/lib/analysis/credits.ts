// Quota in credits, proportional to cost (ADR 008).
// A standard chunk (Haiku) costs ~$0.009; a deep chunk (Sonnet) ~20x more.

import type { AnalysisMode } from "@/lib/pricing";

export const MONTHLY_CREDITS = 20;

export const CREDITS_PER_CHUNK: Record<AnalysisMode, number> = {
  standard: 1,
  deep: 20,
};

export function creditsFor(chunks: number, mode: AnalysisMode): number {
  return chunks * CREDITS_PER_CHUNK[mode];
}

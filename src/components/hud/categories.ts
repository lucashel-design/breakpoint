import type { ProblemCategory } from "@/lib/analysis/types";

// How the six categories read in the UI (ADR 016).
export const CATEGORY_LABELS: Record<ProblemCategory, string> = {
  bug: "Bugs",
  dependency: "Dependencies",
  secret: "Secrets",
  integration: "Integrations",
  build: "Syntax & build",
  security: "Vulnerabilities",
};

export function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category as ProblemCategory] ?? category;
}

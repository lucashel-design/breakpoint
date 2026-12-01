export type Severity = "critical" | "high" | "medium" | "low";

const SOLID: Record<Severity, string> = {
  critical: "bg-critical text-void",
  high: "bg-high text-void",
  medium: "bg-medium text-void",
  low: "bg-low text-void",
};

const OUTLINE: Record<Severity, string> = {
  critical: "border-critical text-critical",
  high: "border-high text-high",
  medium: "border-medium text-medium",
  low: "border-low text-low",
};

export function SeverityChip({ severity, count }: { severity: Severity; count?: number }) {
  const outlined = count !== undefined;
  return (
    <span
      className={`hud inline-flex items-center px-2.5 py-1 font-medium ${
        outlined ? `border ${OUTLINE[severity]}` : SOLID[severity]
      }`}
    >
      {outlined ? `${count} ${severity}` : severity}
    </span>
  );
}

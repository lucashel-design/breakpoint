import type { ComparisonCounts } from "@/lib/analysis/comparison";

/** ✓ fixed · ● still there · ▲ new · ? not checked (ADR 011). */
export function ComparisonBadges({ counts, size = "sm" }: { counts: ComparisonCounts; size?: "sm" | "lg" }) {
  const items = [
    { key: "fixed", icon: "✓", label: "fixed", value: counts.fixed, className: "text-glow" },
    { key: "persisting", icon: "●", label: "still there", value: counts.persisting, className: "text-muted" },
    { key: "new", icon: "▲", label: "new", value: counts.new, className: "text-high" },
    { key: "notChecked", icon: "?", label: "not checked", value: counts.notChecked, className: "text-muted" },
  ].filter((i) => i.key !== "notChecked" || i.value > 0);

  return (
    <ul className={`flex flex-wrap gap-x-5 gap-y-2 ${size === "lg" ? "text-base" : ""}`}>
      {items.map((i) => (
        <li key={i.key} className={`hud ${i.className}`}>
          <span aria-hidden>{i.icon}</span> {i.value} {i.label}
        </li>
      ))}
    </ul>
  );
}

"use client";

import type { ScanFile } from "@/lib/analysis/scan-map";
import { useScanState } from "@/components/three/stationEvents";

const SEVERITY_CLASS = {
  critical: "bg-critical",
  high: "bg-high",
  medium: "bg-medium",
  low: "bg-low",
} as const;

function cellClass(file: ScanFile): string {
  if (file.status === "scanning") return "bg-glow motion-safe:animate-pulse";
  if (file.status === "waiting") return "bg-line-strong";
  return file.severity ? SEVERITY_CLASS[file.severity] : "bg-blue";
}

/**
 * The live scan as a grid of squares, one per file (ADR 020): the stand-in
 * for the 3D cube on phones and machines without a GPU (hidden by CSS when
 * the 3D station is on). Decorative: the progress text is what screen
 * readers follow.
 */
export function ScanGrid() {
  const scan = useScanState();
  if (!scan) return null;
  return (
    <ul aria-hidden className="scan-grid flex flex-wrap gap-1">
      {scan.files.map((file) => (
        <li key={file.path} title={file.path} className={`size-2.5 ${cellClass(file)}`} />
      ))}
    </ul>
  );
}

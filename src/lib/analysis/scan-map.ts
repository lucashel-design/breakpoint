import type { PreparedProject } from "@/lib/prepare/prepare";
import { isTestFile } from "@/lib/secrets/test-files";
import type { Chunk } from "./types";

// The live scan (ADR 020): one entry per file of the project, whose state
// changes while the analysis runs. Pure data, shared by the 3D cube and the
// 2D grid, and unit-tested.

export type Severity = "critical" | "high" | "medium" | "low";

const RANK: Record<Severity, number> = { low: 1, medium: 2, high: 3, critical: 4 };

export function worse(a: Severity | null, b: Severity | null): Severity | null {
  if (!a) return b;
  if (!b) return a;
  return RANK[a] >= RANK[b] ? a : b;
}

/** The most severe problem of each file. */
export function worstByFile(problems: { filePath: string; severity: Severity }[]): Record<string, Severity> {
  const out: Record<string, Severity> = {};
  for (const p of problems) out[p.filePath] = worse(out[p.filePath] ?? null, p.severity)!;
  return out;
}

export type FileStatus = "waiting" | "scanning" | "done";

export type ScanFile = {
  path: string;
  lines: number;
  /** Indices of the chunks that contain (part of) this file. */
  chunks: number[];
  status: FileStatus;
  /** Worst problem found so far; null = none. */
  severity: Severity | null;
};

export type ScanState = {
  phase: "running" | "done";
  files: ScanFile[];
  chunksDone: number;
  chunksTotal: number;
};

/** Boxes shown at most: beyond this, the cube would be too dense to read. */
export const MAX_SCAN_FILES = 512;

/**
 * One entry per analyzed file, in the order the analysis visits them (riskiest
 * first, ADR 008). Files with a masked secret start with that severity.
 */
export function buildScanMap(project: PreparedProject, chunks: Chunk[]): ScanState {
  const byPath = new Map<string, ScanFile>();
  chunks.forEach((chunk, index) => {
    for (const f of chunk.files) {
      const entry = byPath.get(f.path);
      if (entry) {
        if (!entry.chunks.includes(index)) entry.chunks.push(index);
      } else {
        const source = project.files.find((p) => p.path === f.path);
        byPath.set(f.path, {
          path: f.path,
          lines: source ? source.content.split("\n").length : f.content.split("\n").length,
          chunks: [index],
          status: "waiting",
          severity: null,
        });
      }
    }
  });
  const files = [...byPath.values()].slice(0, MAX_SCAN_FILES);
  for (const secret of project.secrets) {
    const file = files.find((f) => f.path === secret.filePath);
    // Same rule as the report (ADR 021): secrets in test files count as low.
    if (file) file.severity = worse(file.severity, isTestFile(secret.filePath) ? "low" : secret.severity);
  }
  return { phase: "running", files, chunksDone: 0, chunksTotal: chunks.length };
}

/** A chunk was sent: its files start scanning (those not finished already). */
export function startChunk(state: ScanState, index: number): ScanState {
  return {
    ...state,
    files: state.files.map((f) =>
      f.chunks.includes(index) && f.status === "waiting" ? { ...f, status: "scanning" } : f,
    ),
  };
}

/**
 * A chunk came back. A file is done once all its chunks are done; its color is
 * the worst severity found in any of them.
 */
export function finishChunk(state: ScanState, index: number, severities: Record<string, Severity>): ScanState {
  const doneUpTo = index; // chunks are sent one after another
  return {
    ...state,
    chunksDone: index + 1,
    files: state.files.map((f) => {
      if (!f.chunks.includes(index)) return f;
      const severity = worse(f.severity, severities[f.path] ?? null);
      const finished = f.chunks.every((c) => c <= doneUpTo);
      return { ...f, severity, status: finished ? "done" : "scanning" };
    }),
  };
}

/** The run ended (completely or not): nothing is scanning any more. */
export function endScan(state: ScanState): ScanState {
  return {
    ...state,
    phase: "done",
    files: state.files.map((f) => (f.status === "scanning" ? { ...f, status: "waiting" } : f)),
  };
}

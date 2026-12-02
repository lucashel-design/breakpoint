import { describe, expect, it } from "vitest";
import type { PreparedProject } from "@/lib/prepare/prepare";
import { buildScanMap, endScan, finishChunk, MAX_SCAN_FILES, startChunk, worstByFile } from "./scan-map";
import type { Chunk } from "./types";

const chunk = (paths: string[]): Chunk => ({
  files: paths.map((path) => ({ path, startLine: 1, content: "x" })),
  context: [],
  map: [],
  mapComplete: true,
});

const project = {
  files: [
    { path: "a.ts", content: "1\n2\n3" },
    { path: "big.ts", content: "1\n2" },
    { path: "c.ts", content: "1" },
  ],
  secrets: [{ filePath: "c.ts", severity: "critical" }],
} as unknown as PreparedProject;

describe("live scan map (ADR 020)", () => {
  it("lists files in analysis order, once, with their line count and secrets", () => {
    const state = buildScanMap(project, [chunk(["big.ts"]), chunk(["big.ts", "a.ts"]), chunk(["c.ts"])]);
    expect(state.files.map((f) => [f.path, f.lines, f.chunks])).toEqual([
      ["big.ts", 2, [0, 1]],
      ["a.ts", 3, [1]],
      ["c.ts", 1, [2]],
    ]);
    expect(state.files[2].severity).toBe("critical"); // masked secret
    expect(state.files.every((f) => f.status === "waiting")).toBe(true);
  });

  it("scans, finishes a split file only after its last chunk, keeps the worst severity", () => {
    let s = buildScanMap(project, [chunk(["big.ts"]), chunk(["big.ts", "a.ts"])]);
    s = startChunk(s, 0);
    expect(s.files.find((f) => f.path === "big.ts")?.status).toBe("scanning");
    s = finishChunk(s, 0, { "big.ts": "high" });
    expect(s.files.find((f) => f.path === "big.ts")).toMatchObject({ status: "scanning", severity: "high" });
    s = startChunk(s, 1);
    s = finishChunk(s, 1, { "big.ts": "medium" });
    expect(s.files.find((f) => f.path === "big.ts")).toMatchObject({ status: "done", severity: "high" });
    expect(s.files.find((f) => f.path === "a.ts")).toMatchObject({ status: "done", severity: null });
    expect(s.chunksDone).toBe(2);
  });

  it("stops scanning when the run ends early", () => {
    let s = buildScanMap(project, [chunk(["a.ts"]), chunk(["c.ts"])]);
    s = endScan(startChunk(s, 0));
    expect(s.phase).toBe("done");
    expect(s.files.some((f) => f.status === "scanning")).toBe(false);
  });

  it("caps the number of boxes", () => {
    const many = Array.from({ length: MAX_SCAN_FILES + 20 }, (_, i) => `f${i}.ts`);
    const s = buildScanMap({ files: [], secrets: [] } as unknown as PreparedProject, [chunk(many)]);
    expect(s.files).toHaveLength(MAX_SCAN_FILES);
  });

  it("keeps the worst severity per file", () => {
    expect(
      worstByFile([
        { filePath: "a.ts", severity: "low" },
        { filePath: "a.ts", severity: "critical" },
        { filePath: "b.ts", severity: "medium" },
      ]),
    ).toEqual({ "a.ts": "critical", "b.ts": "medium" });
  });
});

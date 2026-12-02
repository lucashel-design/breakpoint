"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { analyzeChunkAction, finishAnalysis, startAnalysis } from "@/app/(station)/actions";
import { buildChunks } from "@/lib/analysis/chunks";
import { hashesForChunk, hashProjectFiles } from "@/lib/analysis/file-hashes";
import { buildScanMap, endScan, finishChunk, startChunk } from "@/lib/analysis/scan-map";
import { publishScan } from "@/components/three/stationEvents";
import type { PreparedProject } from "@/lib/prepare/prepare";
import type { AnalysisMode } from "@/lib/pricing";
import type { ProjectTarget } from "./ProjectChoice";

export type RunState =
  | { status: "idle" }
  | { status: "running"; done: number; total: number; problems: number }
  | { status: "error"; message: string };

/**
 * Drives one analysis from the browser (ADR 005): start → one request per
 * chunk → finish. Each request is short, so no server limit is ever reached.
 */
export function useRunAnalysis() {
  const router = useRouter();
  const [state, setState] = useState<RunState>({ status: "idle" });
  const running = useRef(false);

  // Leaving the Scan Bay ends the live scan display (ADR 020).
  useEffect(() => () => publishScan(null), []);

  const run = useCallback(
    async (sourceName: string, project: PreparedProject, mode: AnalysisMode, target: ProjectTarget) => {
      if (running.current) return;
      running.current = true;

      // Everything below can throw (a dropped connection, a server error): the
      // run must always end, never stay stuck in "running" (ADR 021, found by
      // Breakpoint in its own code).
      let analysisId: string | null = null;
      try {
        const chunks = buildChunks(project);
        const allHashes = await hashProjectFiles(project); // ADR 019: did a file change?
        const started = await startAnalysis({
          sourceName,
          mode,
          projectId: target.kind === "existing" ? target.projectId : null,
          newProjectName: target.kind === "new" ? target.name.trim() : null,
          languages: project.languages,
          chunksTotal: chunks.length,
          secrets: project.secrets,
        });
        if (!started.ok) {
          setState({ status: "error", message: started.error });
          return;
        }

        analysisId = started.data.analysisId;
        // The live scan: every file waits, then scans, then shows its result (ADR 020).
        let scan = buildScanMap(project, chunks);
        publishScan(scan);
        let problems = project.secrets.length;
        setState({ status: "running", done: 0, total: chunks.length, problems });

        for (let i = 0; i < chunks.length; i++) {
          scan = startChunk(scan, i);
          publishScan(scan);
          const result = await analyzeChunkAction({
            analysisId,
            chunk: chunks[i],
            fileHashes: hashesForChunk(chunks[i], allHashes),
          });
          // A failed part ends the run: what was analyzed is kept ("partial"),
          // and the report says why the rest is missing (ADR 018).
          if (!result.ok) break;
          problems += result.data.problemsFound;
          scan = finishChunk(scan, i, result.data.fileSeverities);
          publishScan(scan);
          setState({ status: "running", done: i + 1, total: chunks.length, problems });
        }

        await finishAnalysis(analysisId);
        publishScan(endScan(scan));

        // Let the finished cube be seen for a moment before the report opens,
        // only where the cube is shown and motion is welcome.
        if (
          document.documentElement.hasAttribute("data-station-3d") &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          await new Promise((resolve) => setTimeout(resolve, 1600));
        }
        router.push(`/analyses/${analysisId}`);
      } catch {
        publishScan(null);
        setState({
          status: "error",
          message: analysisId
            ? "The connection was interrupted. What was analyzed so far is kept in the Archive."
            : "The connection was interrupted. Check your network and try again.",
        });
      } finally {
        running.current = false;
      }
    },
    [router],
  );

  return { state, run };
}

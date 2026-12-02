"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { analyzeChunkAction, finishAnalysis, startAnalysis } from "@/app/(station)/actions";
import { buildChunks } from "@/lib/analysis/chunks";
import { hashesForChunk, hashProjectFiles } from "@/lib/analysis/file-hashes";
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

  const run = useCallback(
    async (sourceName: string, project: PreparedProject, mode: AnalysisMode, target: ProjectTarget) => {
      if (running.current) return;
      running.current = true;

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
        running.current = false;
        setState({ status: "error", message: started.error });
        return;
      }

      const { analysisId } = started.data;
      let problems = project.secrets.length;
      let lastError = "";
      setState({ status: "running", done: 0, total: chunks.length, problems });

      for (let i = 0; i < chunks.length; i++) {
        const result = await analyzeChunkAction({
          analysisId,
          chunk: chunks[i],
          fileHashes: hashesForChunk(chunks[i], allHashes),
        });
        if (!result.ok) {
          lastError = result.error;
          break; // keep what was analyzed: the analysis becomes "partial"
        }
        problems += result.data.problemsFound;
        setState({ status: "running", done: i + 1, total: chunks.length, problems });
      }

      await finishAnalysis(analysisId);
      running.current = false;

      if (lastError) setState({ status: "error", message: lastError });
      router.push(`/analyses/${analysisId}`);
    },
    [router],
  );

  return { state, run };
}

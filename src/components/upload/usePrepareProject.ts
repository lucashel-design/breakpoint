"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PreparedProject } from "@/lib/prepare/prepare";
import { isZip } from "@/lib/prepare/unzip";
import type { PrepareRequest, PrepareResponse, PrepareStage } from "@/workers/prepare.types";

export type PrepareState =
  | { status: "idle" }
  | { status: "working"; stage: PrepareStage | "reading" }
  | { status: "done"; sourceName: string; result: PreparedProject }
  | { status: "error"; message: string };

/** Sends the chosen files to the preparation worker and tracks its progress. */
export function usePrepareProject() {
  const [state, setState] = useState<PrepareState>({ status: "idle" });
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => () => workerRef.current?.terminate(), []);

  const prepare = useCallback((fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    // One worker per run: a new upload cancels the previous one.
    workerRef.current?.terminate();
    const worker = new Worker(new URL("../../workers/prepare.worker.ts", import.meta.url), {
      type: "module",
    });
    workerRef.current = worker;

    const single = files.length === 1 ? files[0] : null;
    const folderName = files[0].webkitRelativePath.split("/")[0];
    const sourceName = single?.name ?? (folderName || `${files.length} files`);

    const request: PrepareRequest =
      single && isZip(single.name)
        ? { kind: "zip", file: single }
        : {
            kind: "files",
            files: files.map((file) => ({ file, path: file.webkitRelativePath || file.name })),
          };

    worker.onmessage = (event: MessageEvent<PrepareResponse>) => {
      const message = event.data;
      if (message.type === "progress") {
        setState({ status: "working", stage: message.stage });
      } else if (message.type === "done") {
        setState({ status: "done", sourceName, result: message.result });
        worker.terminate();
      } else {
        setState({ status: "error", message: message.message });
        worker.terminate();
      }
    };
    worker.onerror = () => {
      setState({ status: "error", message: "The preparation stopped unexpectedly." });
      worker.terminate();
    };

    setState({ status: "working", stage: "reading" });
    worker.postMessage(request);
  }, []);

  const reset = useCallback(() => setState({ status: "idle" }), []);

  return { state, prepare, reset };
}

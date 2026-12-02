"use client";

import { useRef, useState, type DragEvent } from "react";
import { HudButton } from "@/components/hud/HudButton";
import { HudPanel } from "@/components/hud/HudPanel";
import type { ProjectTarget } from "./ProjectChoice";
import { PrepareSummary } from "./PrepareSummary";
import { useStationBusy } from "@/components/three/stationEvents";
import { usePrepareProject } from "./usePrepareProject";

const STAGE_TEXT = {
  reading: "Reading files…",
  unzipping: "Unzipping…",
  scanning: "Filtering and masking secrets…",
} as const;

type Props = {
  projects: { id: string; name: string }[];
  initialTarget: ProjectTarget;
};

export function UploadPanel({ projects, initialTarget }: Props) {
  const { state, prepare, reset } = usePrepareProject();
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  // A prepared or running analysis would be lost by closing the Scan Bay.
  useStationBusy(state.status === "working" || state.status === "done");

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    prepare(event.dataTransfer.files);
  }

  if (state.status === "done") {
    return (
      <PrepareSummary
        sourceName={state.sourceName}
        result={state.result}
        projects={projects}
        initialTarget={initialTarget}
        onReset={reset}
      />
    );
  }

  return (
    <HudPanel aria-label="Upload a project">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center gap-5 border border-dashed px-6 py-16 text-center transition-colors ${
          dragging ? "border-glow bg-blue/10" : "border-line-strong"
        }`}
      >
        {state.status === "working" ? (
          <p role="status" aria-live="polite" className="hud text-glow">
            {STAGE_TEXT[state.stage]}
          </p>
        ) : (
          <>
            <p className="text-2xl font-light">Drop a file or a .zip here</p>
            <div className="flex flex-wrap justify-center gap-3">
              <HudButton variant="primary" onClick={() => fileInput.current?.click()}>
                File or .zip
              </HudButton>
              <HudButton onClick={() => folderInput.current?.click()}>Folder</HudButton>
            </div>
            <p className="hud text-muted">Prepared in your browser · secrets masked before upload</p>
          </>
        )}
        {state.status === "error" && (
          <p role="alert" className="text-critical">
            {state.message}
          </p>
        )}
      </div>

      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) prepare(e.target.files);
          e.target.value = ""; // so choosing the same file again fires change (ADR 021)
        }}
      />
      <input
        ref={folderInput}
        type="file"
        hidden
        // Non-standard but supported by every current browser: pick a folder.
        {...{ webkitdirectory: "" }}
        onChange={(e) => {
          if (e.target.files) prepare(e.target.files);
          e.target.value = "";
        }}
      />
    </HudPanel>
  );
}

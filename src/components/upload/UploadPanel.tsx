"use client";

import { useRef, useState, type DragEvent } from "react";
import { usePrepareProject } from "./usePrepareProject";
import { PrepareSummary } from "./PrepareSummary";

const STAGE_TEXT = {
  reading: "Reading files…",
  unzipping: "Unzipping…",
  scanning: "Filtering and masking secrets…",
} as const;

export function UploadPanel() {
  const { state, prepare, reset } = usePrepareProject();
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    prepare(event.dataTransfer.files);
  }

  if (state.status === "done") {
    return <PrepareSummary sourceName={state.sourceName} result={state.result} onReset={reset} />;
  }

  return (
    <section aria-labelledby="upload-title" className="flex flex-col gap-4">
      <h2 id="upload-title" className="text-xl font-semibold">
        New analysis
      </h2>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center gap-4 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
          dragging ? "border-current bg-foreground/5" : "border-foreground/20"
        }`}
      >
        {state.status === "working" ? (
          <p role="status" aria-live="polite">
            {STAGE_TEXT[state.stage]}
          </p>
        ) : (
          <>
            <p className="opacity-70">Drop a file or a .zip here, or choose:</p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="rounded-full bg-foreground px-5 py-2 text-background"
              >
                File or .zip
              </button>
              <button
                type="button"
                onClick={() => folderInput.current?.click()}
                className="rounded-full border border-current px-5 py-2"
              >
                Folder
              </button>
            </div>
            <p className="text-sm opacity-60">
              Everything is prepared in your browser. Secrets are masked before anything is sent.
            </p>
          </>
        )}
        {state.status === "error" && (
          <p role="alert" className="text-sm text-red-600">
            {state.message}
          </p>
        )}
      </div>

      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(e) => e.target.files && prepare(e.target.files)}
      />
      <input
        ref={folderInput}
        type="file"
        hidden
        // Non-standard but supported by every current browser: pick a folder.
        {...{ webkitdirectory: "" }}
        onChange={(e) => e.target.files && prepare(e.target.files)}
      />
    </section>
  );
}

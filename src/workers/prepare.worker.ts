/// <reference lib="webworker" />
// Runs the project preparation off the main thread (ADR 007, decision B):
// the page stays responsive while a large .zip is unzipped and scanned.

import { prepareProject, type RawFile } from "@/lib/prepare/prepare";
import { filesFromZip } from "@/lib/prepare/unzip";
import type { PrepareRequest, PrepareResponse } from "./prepare.types";

const scope = self as unknown as DedicatedWorkerGlobalScope;

function send(message: PrepareResponse) {
  scope.postMessage(message);
}

// Workers can read files synchronously, which keeps prepareProject() simple.
const reader = new FileReaderSync();

function readFile(file: File): Uint8Array {
  return new Uint8Array(reader.readAsArrayBuffer(file));
}

scope.onmessage = (event: MessageEvent<PrepareRequest>) => {
  try {
    const request = event.data;
    let raw: RawFile[];

    if (request.kind === "zip") {
      send({ type: "progress", stage: "unzipping" });
      raw = filesFromZip(readFile(request.file));
    } else {
      raw = request.files.map(({ file, path }) => ({
        path,
        size: file.size,
        read: () => readFile(file),
      }));
    }

    send({ type: "progress", stage: "scanning" });
    send({ type: "done", result: prepareProject(raw) });
  } catch (error) {
    send({
      type: "error",
      message: error instanceof Error ? error.message : "Could not read the upload.",
    });
  }
};

import type { PreparedProject } from "@/lib/prepare/prepare";

export type PrepareRequest =
  | { kind: "zip"; file: File }
  | { kind: "files"; files: { file: File; path: string }[] };

export type PrepareStage = "unzipping" | "scanning";

export type PrepareResponse =
  | { type: "progress"; stage: PrepareStage }
  | { type: "done"; result: PreparedProject }
  | { type: "error"; message: string };

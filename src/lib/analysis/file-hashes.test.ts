import { describe, expect, it } from "vitest";
import type { PreparedProject } from "@/lib/prepare/prepare";
import { hashesForChunk, hashProjectFiles } from "./file-hashes";

const project = {
  files: [
    { path: "a.ts", kind: "source", language: "typescript", content: "abc" },
    { path: "b.ts", kind: "source", language: "typescript", content: "abd" },
  ],
} as unknown as PreparedProject;

describe("file hashes (ADR 019)", () => {
  it("hashes each file with SHA-256", async () => {
    const hashes = await hashProjectFiles(project);
    expect(hashes["a.ts"]).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hashes["b.ts"]).not.toBe(hashes["a.ts"]);
  });

  it("sends only the hashes of the files in a chunk, once per split file", async () => {
    const hashes = await hashProjectFiles(project);
    const chunk = {
      files: [
        { path: "a.ts", startLine: 1, content: "a" },
        { path: "a.ts", startLine: 2, content: "bc" },
      ],
      context: [],
      map: [],
      mapComplete: true,
    };
    expect(hashesForChunk(chunk, hashes)).toEqual({ "a.ts": hashes["a.ts"] });
  });
});

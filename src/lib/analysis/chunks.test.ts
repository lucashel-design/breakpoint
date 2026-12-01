import { describe, expect, it } from "vitest";
import type { PreparedFile, PreparedProject } from "@/lib/prepare/prepare";
import { buildChunks } from "./chunks";

function project(files: PreparedFile[]): PreparedProject {
  return {
    files,
    languages: [],
    secrets: [],
    envKeys: [],
    skipped: { "ignored-folder": 0, "unsupported-type": 0, "too-large": 0, binary: 0, "limit-reached": 0 },
    skippedPaths: [],
    totalChars: 0,
    estimatedTokens: 0,
  };
}

const src = (path: string, content: string): PreparedFile => ({
  path,
  kind: "source",
  language: "typescript",
  content,
});

describe("buildChunks", () => {
  it("puts risky files first and sends package.json as context in every chunk", () => {
    const chunks = buildChunks(
      project([
        src("a/plain.ts", "x".repeat(400)),
        src("b/api.ts", "await fetch(url); process.env.KEY;" + "y".repeat(400)),
        { path: "package.json", kind: "config", language: "javascript", content: "{}" },
      ]),
      150, // tiny budget (tokens) to force several chunks
    );
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].files[0].path).toBe("b/api.ts");
    for (const chunk of chunks) expect(chunk.context.map((f) => f.path)).toEqual(["package.json"]);
  });

  it("splits a file larger than a chunk and keeps real line numbers", () => {
    const content = Array.from({ length: 100 }, (_, i) => `line ${i + 1} ${"z".repeat(30)}`).join("\n");
    const chunks = buildChunks(project([src("big.ts", content)]), 300);
    const parts = chunks.flatMap((c) => c.files);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts[0].startLine).toBe(1);
    const second = parts[1];
    expect(second.content.split("\n")[0]).toBe(`line ${second.startLine} ${"z".repeat(30)}`);
    expect(parts.map((p) => p.content).join("\n")).toBe(content);
  });

  it("analyzes a project with only package.json", () => {
    const chunks = buildChunks(
      project([{ path: "package.json", kind: "config", language: "javascript", content: "{}" }]),
    );
    expect(chunks).toHaveLength(1);
    expect(chunks[0].files[0].path).toBe("package.json");
  });
});

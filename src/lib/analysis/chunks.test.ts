import { describe, expect, it } from "vitest";
import type { PreparedFile, PreparedProject } from "@/lib/prepare/prepare";
import { buildChunks, projectMap } from "./chunks";

function project(files: PreparedFile[]): PreparedProject {
  return {
    files,
    languages: [],
    secrets: [],
    envKeys: [],
    skipped: { "ignored-folder": 0, "unsupported-type": 0, "too-large": 0, binary: 0, "limit-reached": 0 },
    skippedPaths: [],
    allPaths: [],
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
    for (const chunk of chunks) {
      expect(chunk.context.map((f) => f.path)).toEqual(["package.json"]);
      expect(chunk.map).toEqual(["a/plain.ts", "b/api.ts", "package.json"]); // whole project, every chunk
      expect(chunk.mapComplete).toBe(true);
    }
  });

  it("analyzes entry points and dangerous code before plain code (security)", () => {
    const chunks = buildChunks(
      project([
        src("a/util.ts", "export const add = (a: number, b: number) => a + b;"),
        src("app/api/users/route.ts", "export async function GET(req: Request) { return Response.json(1); }"),
        src("b/view.tsx", "<div dangerouslySetInnerHTML={{ __html: html }} />"),
      ]),
    );
    expect(chunks[0].files.map((f) => f.path).slice(0, 2).sort()).toEqual(["app/api/users/route.ts", "b/view.tsx"]);
  });

  it("marks the project map as complete only when nothing was cut", () => {
    const small = { ...project([src("a.ts", "x")]), allPaths: ["a.ts", "styles.css"] };
    expect(buildChunks(small)[0]).toMatchObject({ map: ["a.ts", "styles.css"], mapComplete: true });

    const big = { ...project([src("a.ts", "x")]), allPaths: Array.from({ length: 301 }, (_, i) => `f${i}.css`) };
    expect(buildChunks(big)[0].mapComplete).toBe(false);
  });

  it("caps the project map and keeps entry points and auth files in it", () => {
    const paths = [
      ...Array.from({ length: 50 }, (_, i) => `src/components/C${i}.tsx`),
      "src/proxy.ts",
      "src/lib/auth.ts",
    ];
    const map = projectMap(paths, 10);
    expect(map).toHaveLength(10);
    expect(map).toContain("src/proxy.ts");
    expect(map).toContain("src/lib/auth.ts");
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

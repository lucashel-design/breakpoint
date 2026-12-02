import { zipSync, strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { classify, stripCommonRoot } from "./filter";
import { prepareProject, type RawFile } from "./prepare";
import { filesFromZip } from "./unzip";

function file(path: string, content: string | Uint8Array): RawFile {
  const bytes = typeof content === "string" ? strToU8(content) : content;
  return { path, size: bytes.length, read: () => bytes };
}

function unreadable(path: string, size = 10): RawFile {
  return {
    path,
    size,
    read: () => {
      throw new Error(`${path} should not have been read`);
    },
  };
}

describe("classify", () => {
  it.each([
    ["src/app.ts", true],
    ["app/main.py", true],
    ["package.json", true],
    ["requirements.txt", true],
    [".env.local", true],
    ["node_modules/react/index.js", false],
    ["api/.venv/lib/x.py", false],
    ["public/logo.png", false],
    ["README.md", false],
  ])("%s → accepted: %s", (path, accepted) => {
    expect(classify(path).accepted).toBe(accepted);
  });
});

describe("stripCommonRoot", () => {
  it("removes a folder that wraps everything", () => {
    expect(stripCommonRoot(["app/a.ts", "app/src/b.ts"])).toEqual(["a.ts", "src/b.ts"]);
  });
  it("keeps paths with different roots", () => {
    expect(stripCommonRoot(["web/a.ts", "api/b.py"])).toEqual(["web/a.ts", "api/b.py"]);
  });
});

describe("prepareProject", () => {
  it("keeps source files, detects languages and never reads ignored files", () => {
    const result = prepareProject([
      file("my-app/src/index.ts", "export const a = 1;"),
      file("my-app/api/main.py", "print('hi')"),
      unreadable("my-app/node_modules/x/index.js"),
      unreadable("my-app/logo.png"),
    ]);
    expect(result.files.map((f) => f.path)).toEqual(["api/main.py", "src/index.ts"]);
    expect(result.languages).toEqual(["python", "typescript"]);
    expect(result.skipped["ignored-folder"]).toBe(1);
    expect(result.skipped["unsupported-type"]).toBe(1);
    // The project map sees the image (it can be imported) but not node_modules.
    expect(result.allPaths).toEqual(["api/main.py", "logo.png", "src/index.ts"]);
  });

  it("masks secrets in the content that will be sent", () => {
    const key = "AKIA" + "ABCDEFGHIJKLMNOP";
    const result = prepareProject([file("s3.js", `const k = "${key}";`)]);
    expect(result.files[0].content).not.toContain(key);
    expect(result.secrets).toHaveLength(1);
  });

  it("masks .env values and collects their keys", () => {
    const result = prepareProject([
      file(".env", "DATABASE_URL=postgres://u:p@h/db\nPORT=3000"),
      file("index.js", "process.env.PORT"),
    ]);
    const env = result.files.find((f) => f.kind === "env");
    expect(env?.content).not.toContain("postgres://");
    expect(result.envKeys).toEqual(["DATABASE_URL", "PORT"]);
  });

  it("skips binaries and files over the size limit", () => {
    const result = prepareProject([
      file("weird.js", new Uint8Array([104, 0, 105])),
      unreadable("big.ts", 400 * 1024),
    ]);
    expect(result.files).toHaveLength(0);
    expect(result.skipped.binary).toBe(1);
    expect(result.skippedPaths).toEqual([{ path: "big.ts", reason: "too-large" }]);
  });

  it("estimates tokens from the masked text", () => {
    const result = prepareProject([file("a.ts", "x".repeat(400))]);
    expect(result.estimatedTokens).toBe(100);
  });
});

describe("filesFromZip", () => {
  it("unzips only what passes the filter", () => {
    const zip = zipSync({
      "proj/src/a.ts": strToU8("export const a = 1;"),
      "proj/node_modules/lib/index.js": strToU8("module.exports = 1;"),
      "proj/image.png": new Uint8Array([1, 2, 3]),
    });
    const result = prepareProject(filesFromZip(zip));
    expect(result.files.map((f) => f.path)).toEqual(["src/a.ts"]);
    expect(result.skipped["ignored-folder"]).toBe(1);
    expect(result.skipped["unsupported-type"]).toBe(1);
  });
});

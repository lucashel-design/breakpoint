import {
  CONFIG_FILES,
  IGNORED_DIRS,
  SOURCE_EXTENSIONS,
  type Language,
} from "./config";

export type FileKind = "source" | "config" | "env";

export type Classification =
  | { accepted: true; kind: FileKind; language: Language | null }
  | { accepted: false; reason: "ignored-folder" | "unsupported-type" };

export function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\.?\//, "");
}

function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

function extension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot).toLowerCase() : "";
}

export function isInIgnoredDir(path: string): boolean {
  const parts = normalizePath(path).split("/");
  parts.pop(); // the file name itself
  return parts.some((part) => IGNORED_DIRS.has(part));
}

export function isEnvFile(name: string): boolean {
  return name === ".env" || name.startsWith(".env.");
}

/** Decides from the path alone whether a file is worth reading. */
export function classify(path: string): Classification {
  if (isInIgnoredDir(path)) return { accepted: false, reason: "ignored-folder" };

  const name = baseName(normalizePath(path));
  if (isEnvFile(name)) return { accepted: true, kind: "env", language: null };
  if (CONFIG_FILES.has(name)) {
    return {
      accepted: true,
      kind: "config",
      language: name === "package.json" ? "javascript" : "python",
    };
  }

  const language = SOURCE_EXTENSIONS[extension(name)];
  if (language) return { accepted: true, kind: "source", language };

  return { accepted: false, reason: "unsupported-type" };
}

/**
 * Removes a folder that wraps every file (e.g. "my-app/src/a.ts" when the
 * whole upload is inside "my-app"), so reports show "src/a.ts".
 */
export function stripCommonRoot(paths: string[]): string[] {
  if (paths.length === 0) return paths;
  const first = paths[0].split("/");
  if (first.length < 2) return paths;
  const root = first[0] + "/";
  return paths.every((p) => p.startsWith(root))
    ? paths.map((p) => p.slice(root.length))
    : paths;
}

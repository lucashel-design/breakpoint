import { CHARS_PER_TOKEN, LIMITS, type Language } from "./config";
import { classify, normalizePath, stripCommonRoot, type FileKind } from "./filter";
import { maskEnvFile, maskSecrets, type SecretFinding } from "@/lib/secrets/mask";

/** A file as it comes from the upload, before any processing. */
export type RawFile = {
  path: string;
  size: number;
  /** Read only for files that pass the path filter. */
  read: () => Uint8Array;
};

export type PreparedFile = {
  path: string;
  kind: FileKind;
  language: Language | null;
  /** Content with every secret already masked. */
  content: string;
};

export type SkipReason =
  | "ignored-folder"
  | "unsupported-type"
  | "too-large"
  | "binary"
  | "limit-reached";

export type PreparedProject = {
  files: PreparedFile[];
  languages: Language[];
  secrets: SecretFinding[];
  /** Variable names defined in .env* files. */
  envKeys: string[];
  skipped: Record<SkipReason, number>;
  /** Paths skipped by size or limits: the user should know about these. */
  skippedPaths: { path: string; reason: SkipReason }[];
  /**
   * Every file of the project, analyzed or not (styles, images, data…), except
   * ignored folders like node_modules. Feeds the project map (ADR 016): an
   * import of "./styles.css" must not look like a missing file.
   */
  allPaths: string[];
  totalChars: number;
  estimatedTokens: number;
};

const decoder = new TextDecoder("utf-8", { fatal: false });

/** Text files never contain a NUL byte in practice; binaries almost always do. */
function looksBinary(bytes: Uint8Array): boolean {
  const end = Math.min(bytes.length, 8000);
  for (let i = 0; i < end; i++) if (bytes[i] === 0) return true;
  return false;
}

/**
 * Turns raw upload files into masked text ready for analysis.
 * Pure function: no DOM, no network. Runs in a Web Worker in the app and
 * directly in unit tests.
 */
export function prepareProject(input: RawFile[]): PreparedProject {
  const paths = stripCommonRoot(input.map((f) => normalizePath(f.path)));
  const skipped: Record<SkipReason, number> = {
    "ignored-folder": 0,
    "unsupported-type": 0,
    "too-large": 0,
    binary: 0,
    "limit-reached": 0,
  };
  const skippedPaths: PreparedProject["skippedPaths"] = [];
  const allPaths: string[] = [];
  const files: PreparedFile[] = [];
  const secrets: SecretFinding[] = [];
  const envKeys = new Set<string>();
  const languages = new Set<Language>();
  let totalBytes = 0;
  let totalChars = 0;

  // Sorted so results are the same whatever order the browser gives.
  const order = input
    .map((file, i) => ({ file, path: paths[i] }))
    .sort((a, b) => a.path.localeCompare(b.path));

  for (const { file, path } of order) {
    const c = classify(path);
    if (c.accepted || c.reason !== "ignored-folder") allPaths.push(path);
    if (!c.accepted) {
      skipped[c.reason]++;
      continue;
    }
    if (file.size > LIMITS.maxFileBytes) {
      skipped["too-large"]++;
      skippedPaths.push({ path, reason: "too-large" });
      continue;
    }
    if (files.length >= LIMITS.maxFiles || totalBytes + file.size > LIMITS.maxTotalBytes) {
      skipped["limit-reached"]++;
      skippedPaths.push({ path, reason: "limit-reached" });
      continue;
    }

    const bytes = file.read();
    if (looksBinary(bytes)) {
      skipped.binary++;
      continue;
    }

    const text = decoder.decode(bytes);
    let content: string;
    if (c.kind === "env") {
      const result = maskEnvFile(text, path);
      result.keys.forEach((k) => envKeys.add(k));
      // Values may still hide provider keys in odd formats: run both checks.
      const second = maskSecrets(result.masked, path);
      content = second.masked;
      secrets.push(...result.findings, ...second.findings);
    } else {
      const result = maskSecrets(text, path);
      content = result.masked;
      secrets.push(...result.findings);
    }

    if (c.kind === "source" && c.language) languages.add(c.language);
    totalBytes += file.size;
    totalChars += content.length;
    files.push({ path, kind: c.kind, language: c.language, content });
  }

  return {
    files,
    languages: [...languages].sort(),
    secrets,
    envKeys: [...envKeys].sort(),
    skipped,
    skippedPaths,
    allPaths,
    totalChars,
    estimatedTokens: Math.ceil(totalChars / CHARS_PER_TOKEN),
  };
}

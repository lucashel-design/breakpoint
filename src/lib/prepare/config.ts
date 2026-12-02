// Rules for what Breakpoint reads from an upload (ADR 007).

export const LIMITS = {
  maxFileBytes: 300 * 1024,
  maxFiles: 1000,
  maxTotalBytes: 8 * 1024 * 1024,
} as const;

/** Any path containing one of these folders is skipped without being read. */
export const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".turbo",
  ".vercel",
  ".cache",
  "dist",
  "build",
  "out",
  "coverage",
  ".venv",
  "venv",
  "env",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  "site-packages",
]);

export type Language = "javascript" | "typescript" | "python";

export const SOURCE_EXTENSIONS: Record<string, Language> = {
  ".js": "javascript",
  ".jsx": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".ts": "typescript",
  ".tsx": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".py": "python",
};

/** Config files read for dependencies and environment variables. */
export const CONFIG_FILES = new Set([
  "package.json",
  // Compiler settings (path aliases, strictness): needed to judge build errors (ADR 016).
  "tsconfig.json",
  "jsconfig.json",
  "requirements.txt",
  "pyproject.toml",
]);

/** Rough rule: about 4 characters per token (ADR 007, decision F). */
export const CHARS_PER_TOKEN = 4;

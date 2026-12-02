import type { PreparedFile, PreparedProject } from "@/lib/prepare/prepare";
import { CHARS_PER_TOKEN } from "@/lib/prepare/config";
import { LIMITS, type Chunk, type ChunkFile } from "./types";

const CONTEXT_FILES = new Set(["package.json", "requirements.txt", "pyproject.toml", "tsconfig.json", "jsconfig.json"]);

// Code that talks to the outside world or reads configuration breaks most
// often, so it is analyzed first (ADR 008, decision A).
const RISK_SIGNALS = [
  /\bfetch\(/,
  /\baxios\b/,
  /\brequests\.|\bhttpx\b/,
  /process\.env|os\.environ|os\.getenv/,
  /\bexec\(|child_process|subprocess/,
  /\b(stripe|supabase|firebase|prisma|boto3|openai|anthropic)\b/i,
  /\bnew WebSocket\(|\bcreateClient\(/,
  // Entry points and dangerous sinks: where vulnerabilities live (ADR 016).
  /export (async )?function (GET|POST|PUT|PATCH|DELETE)\b|["']use server["']/,
  /\b(app|router)\.(get|post|put|patch|delete)\(|@(app|router)\.(route|get|post)/,
  /dangerouslySetInnerHTML|\.innerHTML\s*=|\beval\(|new Function\(/,
  /\b(SELECT|INSERT|UPDATE|DELETE)\b[^;\n]*(\$\{|\+\s*\w|%s|\.format\()/i,
  /\b(cookies|jwt|session|bcrypt|password)\b/i,
];

/** Files whose path says "entry point or security": listed first in the project map. */
const MAP_PRIORITY = /(route|middleware|proxy|auth|api|action|server|session|login|admin|db|model|config)/i;

/**
 * The project's file list sent with every chunk (ADR 016). Capped so it costs
 * a few thousand tokens at most; entry points and security files come first.
 */
export function projectMap(paths: string[], max: number = LIMITS.maxMapPaths): string[] {
  const sorted = [...new Set(paths)].sort();
  if (sorted.length <= max) return sorted;
  const important = sorted.filter((p) => MAP_PRIORITY.test(p));
  const rest = sorted.filter((p) => !MAP_PRIORITY.test(p));
  return [...important, ...rest].slice(0, max).sort();
}

function riskScore(file: PreparedFile): number {
  if (file.kind === "env") return 100;
  return RISK_SIGNALS.reduce((score, re) => score + (re.test(file.content) ? 1 : 0), 0);
}

function tokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

function baseName(path: string) {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** Splits a file that alone is bigger than a chunk into line ranges. */
function splitFile(file: PreparedFile, budget: number): ChunkFile[] {
  const lines = file.content.split("\n");
  const parts: ChunkFile[] = [];
  let start = 0;
  while (start < lines.length) {
    let end = start;
    let size = 0;
    while (end < lines.length && size + tokens(lines[end] + "\n") <= budget) {
      size += tokens(lines[end] + "\n");
      end++;
    }
    if (end === start) end = start + 1; // a single giant line still moves forward
    parts.push({ path: file.path, startLine: start + 1, content: lines.slice(start, end).join("\n") });
    start = end;
  }
  return parts;
}

/**
 * Groups prepared files into chunks of about LIMITS.chunkTokens.
 * Riskier files come first; within the same risk, files of the same folder
 * stay together so the AI sees related code side by side.
 */
export function buildChunks(project: PreparedProject, budget: number = LIMITS.chunkTokens): Chunk[] {
  const context: ChunkFile[] = project.files
    .filter((f) => f.kind === "config" && CONTEXT_FILES.has(baseName(f.path)))
    .map((f) => ({ path: f.path, startLine: 1, content: f.content }));
  const allPaths = new Set([...project.allPaths, ...project.files.map((f) => f.path)]);
  const map = projectMap([...allPaths]);
  const mapComplete = map.length === allPaths.size;
  const contextTokens =
    context.reduce((sum, f) => sum + tokens(f.content), 0) + tokens(map.join("\n"));
  const room = Math.max(budget - contextTokens, Math.floor(budget / 2));

  const analyzable = project.files
    .filter((f) => f.kind !== "config")
    .sort((a, b) => riskScore(b) - riskScore(a) || a.path.localeCompare(b.path));

  const pieces = analyzable.flatMap((f) =>
    tokens(f.content) > room ? splitFile(f, room) : [{ path: f.path, startLine: 1, content: f.content }],
  );

  const chunks: Chunk[] = [];
  let current: ChunkFile[] = [];
  let used = 0;
  for (const piece of pieces) {
    const size = tokens(piece.content);
    if (current.length > 0 && (used + size > room || current.length >= LIMITS.maxFilesPerChunk)) {
      chunks.push({ files: current, context, map, mapComplete });
      current = [];
      used = 0;
    }
    current.push(piece);
    used += size;
  }
  if (current.length > 0) chunks.push({ files: current, context, map, mapComplete });

  // A project with only config files is still worth one look (dependencies).
  if (chunks.length === 0 && context.length > 0) {
    chunks.push({ files: context, context: [], map, mapComplete });
  }
  return chunks;
}

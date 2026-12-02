import { z } from "zod";

// Shapes shared by the browser (building chunks) and the server (validating
// them). Every Server Action validates its input with these schemas: the
// browser is never trusted.

export const LIMITS = {
  /** Target size of one chunk. Below Haiku's 100k-token price tier (ADR 001). */
  chunkTokens: 60_000,
  /** Hard cap checked on the server (characters ≈ tokens × 4, plus margin). */
  maxChunkChars: 300_000,
  maxFilesPerChunk: 200,
  maxChunksPerAnalysis: 50,
  maxProblemsPerChunk: 25,
  maxSnippetLines: 20,
  /** Paths listed in the project map sent with every chunk (ADR 016). */
  maxMapPaths: 300,
} as const;

/** The six categories every analysis checks (ADR 016). */
export const PROBLEM_CATEGORIES = ["bug", "dependency", "secret", "integration", "build", "security"] as const;
export type ProblemCategory = (typeof PROBLEM_CATEGORIES)[number];

export const languageSchema = z.enum(["javascript", "typescript", "python"]);

export const chunkFileSchema = z.object({
  path: z.string().min(1).max(500),
  /** First line number of `content` in the real file (files may be split). */
  startLine: z.number().int().min(1),
  content: z.string(),
});

export const chunkSchema = z.object({
  files: z.array(chunkFileSchema).min(1).max(LIMITS.maxFilesPerChunk),
  /** package.json, tsconfig.json…: sent with every chunk as context. */
  context: z.array(chunkFileSchema).max(10),
  /**
   * Paths of the whole project (ADR 016), so the AI knows that, for example,
   * an auth middleware exists in a file it is not reading now.
   */
  map: z.array(z.string().min(1).max(500)).max(LIMITS.maxMapPaths).default([]),
  /** True when `map` lists every file of the project (not cut at maxMapPaths). */
  mapComplete: z.boolean().default(false),
});

export type ChunkFile = z.infer<typeof chunkFileSchema>;
export type Chunk = z.infer<typeof chunkSchema>;

export const secretFindingSchema = z.object({
  type: z.string().max(50),
  label: z.string().max(100),
  severity: z.enum(["critical", "high", "medium"]),
  filePath: z.string().max(500),
  line: z.number().int().min(1),
  snippet: z.string().max(4000),
});

export const startAnalysisSchema = z.object({
  sourceName: z.string().min(1).max(200),
  mode: z.enum(["standard", "deep"]),
  projectId: z.uuid().nullable(),
  /** Creates (or reuses) a project with this name. Ignored when projectId is set. */
  newProjectName: z.string().trim().min(1).max(80).nullable().default(null),
  languages: z.array(languageSchema).max(3),
  chunksTotal: z.number().int().min(1).max(LIMITS.maxChunksPerAnalysis),
  secrets: z.array(secretFindingSchema).max(200),
});

export type StartAnalysisInput = z.infer<typeof startAnalysisSchema>;

export const analyzeChunkSchema = z.object({
  analysisId: z.uuid(),
  chunk: chunkSchema,
  /**
   * SHA-256 of the whole file for each file in this chunk (ADR 019). Only
   * used to know whether a file changed between two analyses.
   */
  fileHashes: z
    .record(z.string().max(500), z.string().regex(/^[0-9a-f]{64}$/))
    .refine((r) => Object.keys(r).length <= LIMITS.maxFilesPerChunk, "Too many file hashes.")
    .default({}),
});

// ---------------------------------------------------------------------------
// What the AI must return. Kept free of min/max constraints, which structured
// outputs do not enforce; those limits are checked after parsing instead.
// ---------------------------------------------------------------------------

export const aiProblemSchema = z.strictObject({
  category: z.enum(PROBLEM_CATEGORIES),
  severity: z.enum(["critical", "high", "medium", "low"]),
  file_path: z.string(),
  line_start: z.number().int(),
  line_end: z.number().int(),
  title: z.string(),
  explanation: z.string(),
  reason: z.string(),
  solution: z.string(),
  snippet: z.string(),
  /** Security problems only: who attacks, how, and what they gain. Else "". */
  attack_scenario: z.string(),
});

export const aiResponseSchema = z.strictObject({
  problems: z.array(aiProblemSchema),
});

export type AiProblem = z.infer<typeof aiProblemSchema>;

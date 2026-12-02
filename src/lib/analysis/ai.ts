import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { AnalysisMode } from "@/lib/pricing";
import { buildUserMessage, SYSTEM_PROMPT } from "./prompt";
import { aiResponseSchema, LIMITS, PROBLEM_CATEGORIES, type AiProblem, type Chunk } from "./types";

// The only file that talks to the AI provider (ADR 001: the adapter).
// Switching provider means rewriting this file, nothing else.

export const MODELS: Record<AnalysisMode, string> = {
  standard: "claude-haiku-5-5",
  deep: "claude-sonnet-5-5",
};

const MAX_OUTPUT_TOKENS = 16_000;
const MAX_ATTEMPTS = 3; // first try + 2 retries (algorithm step 3)

/**
 * JSON Schema sent as `output_config.format` (structured outputs). Written by
 * hand so it only uses features the API supports; a unit test keeps it in
 * sync with `aiResponseSchema` (Zod), which validates the answer again.
 */
export const RESPONSE_JSON_SCHEMA = {
  type: "object",
  properties: {
    problems: {
      type: "array",
      items: {
        type: "object",
        properties: {
          category: { type: "string", enum: [...PROBLEM_CATEGORIES] },
          severity: { type: "string", enum: ["critical", "high", "medium", "low"] },
          file_path: { type: "string" },
          line_start: { type: "integer" },
          line_end: { type: "integer" },
          title: { type: "string" },
          explanation: { type: "string" },
          reason: { type: "string" },
          solution: { type: "string" },
          snippet: { type: "string" },
          attack_scenario: { type: "string" },
        },
        required: [
          "category",
          "severity",
          "file_path",
          "line_start",
          "line_end",
          "title",
          "explanation",
          "reason",
          "solution",
          "snippet",
          "attack_scenario",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["problems"],
  additionalProperties: false,
} as const;

export type ChunkAnalysis = {
  problems: AiProblem[];
  inputTokens: number;
  outputTokens: number;
};

export class AiAnalysisError extends Error {}

/** Minimal surface of the SDK we use, so tests can pass a fake client. */
export type MessagesClient = Pick<Anthropic["messages"], "create">;

let defaultClient: MessagesClient | null = null;
function getClient(): MessagesClient {
  // The SDK already retries connection errors, 429 and 5xx twice. The timeout
  // keeps a hung call from holding the function until its 300 s limit
  // (ADR 021); a chunk normally answers in well under a minute.
  defaultClient ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 120_000, maxRetries: 2 }).messages;
  return defaultClient;
}

/** Keeps the AI's answer inside our own limits, whatever it returned. */
function clean(problems: AiProblem[], chunk: Chunk): AiProblem[] {
  const known = new Set([...chunk.files, ...chunk.context].map((f) => f.path));
  return problems
    .filter((p) => known.has(p.file_path)) // never invented files
    .slice(0, LIMITS.maxProblemsPerChunk)
    .map((p) => {
      const start = Math.max(1, p.line_start);
      return {
        ...p,
        line_start: start,
        line_end: Math.max(start, p.line_end),
        snippet: p.snippet.split("\n").slice(0, LIMITS.maxSnippetLines).join("\n"),
      };
    });
}

export async function analyzeChunk(
  chunk: Chunk,
  mode: AnalysisMode,
  client: MessagesClient = getClient(),
): Promise<ChunkAnalysis> {
  let inputTokens = 0;
  let outputTokens = 0;
  let lastError = "";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const message = await client.create({
      model: MODELS[mode],
      max_tokens: MAX_OUTPUT_TOKENS,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserMessage(chunk) }],
      output_config: { format: { type: "json_schema", schema: RESPONSE_JSON_SCHEMA } },
    });

    // Every attempt is paid, so every attempt is counted.
    inputTokens += message.usage.input_tokens;
    outputTokens += message.usage.output_tokens;

    if (message.stop_reason === "refusal") {
      throw new AiAnalysisError("The model refused to analyze this part of the project.");
    }

    const text = message.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");

    try {
      const parsed = aiResponseSchema.parse(JSON.parse(text));
      return { problems: clean(parsed.problems, chunk), inputTokens, outputTokens };
    } catch (error) {
      // Usually a truncated answer (stop_reason "max_tokens"): try again.
      lastError = error instanceof Error ? error.message : String(error);
    }
  }

  // The details go to the server logs; the user gets a plain message (ADR 018).
  console.error(`Invalid AI response after ${MAX_ATTEMPTS} attempts: ${lastError}`);
  throw new AiAnalysisError("The AI returned an unreadable answer for part of the project. Try again.");
}

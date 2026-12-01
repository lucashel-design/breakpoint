import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { aiProblemSchema } from "./types";
import { AiAnalysisError, analyzeChunk, RESPONSE_JSON_SCHEMA, type MessagesClient } from "./ai";
import { buildUserMessage, SYSTEM_PROMPT } from "./prompt";
import type { Chunk } from "./types";

const chunk: Chunk = {
  files: [{ path: "src/api.ts", startLine: 1, content: "const r = await fetch(url);\nreturn r.json();" }],
  context: [],
};

const problem = {
  category: "integration",
  severity: "high",
  file_path: "src/api.ts",
  line_start: 1,
  line_end: 2,
  title: "HTTP status not checked",
  explanation: "Fetches a URL and parses JSON.",
  reason: "A 500 response with an HTML body makes r.json() throw.",
  solution: "Check r.ok before parsing.",
  snippet: "const r = await fetch(url);\nreturn r.json();",
};

function fakeClient(...texts: string[]) {
  const create = vi.fn();
  texts.forEach((text) =>
    create.mockResolvedValueOnce({
      content: [{ type: "text", text }],
      stop_reason: "end_turn",
      usage: { input_tokens: 1000, output_tokens: 100 },
    }),
  );
  return { client: { create } as unknown as MessagesClient, create };
}

describe("analyzeChunk", () => {
  it("returns validated problems and token usage", async () => {
    const { client, create } = fakeClient(JSON.stringify({ problems: [problem] }));
    const result = await analyzeChunk(chunk, "standard", client);
    expect(result.problems).toEqual([problem]);
    expect(result.inputTokens).toBe(1000);
    const request = create.mock.calls[0][0];
    expect(request.model).toBe("claude-haiku-5-5");
    expect(request.output_config.format.type).toBe("json_schema");
  });

  it("retries an invalid answer and counts the tokens of every attempt", async () => {
    const { client, create } = fakeClient('{"problems": [', JSON.stringify({ problems: [] }));
    const result = await analyzeChunk(chunk, "deep", client);
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[0][0].model).toBe("claude-sonnet-5-5");
    expect(result).toEqual({ problems: [], inputTokens: 2000, outputTokens: 200 });
  });

  it("gives up after three invalid answers", async () => {
    const { client } = fakeClient("nope", "nope", "nope");
    await expect(analyzeChunk(chunk, "standard", client)).rejects.toBeInstanceOf(AiAnalysisError);
  });

  it("drops problems in files that were not sent and fixes impossible lines", async () => {
    const invented = { ...problem, file_path: "src/other.ts" };
    const backwards = { ...problem, line_start: 0, line_end: -3 };
    const { client } = fakeClient(JSON.stringify({ problems: [invented, backwards] }));
    const result = await analyzeChunk(chunk, "standard", client);
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toMatchObject({ line_start: 1, line_end: 1 });
  });
});

describe("response schema", () => {
  it("JSON Schema sent to the API matches the Zod schema", () => {
    const jsonKeys = Object.keys(RESPONSE_JSON_SCHEMA.properties.problems.items.properties).sort();
    expect(jsonKeys).toEqual(Object.keys(aiProblemSchema.shape).sort());
    expect([...RESPONSE_JSON_SCHEMA.properties.problems.items.required].sort()).toEqual(jsonKeys);
  });
});

describe("prompt", () => {
  it("numbers lines from the real start line and fences the code", () => {
    const message = buildUserMessage({
      files: [{ path: "a.py", startLine: 41, content: "x = 1\ny = 2" }],
      context: [],
    });
    expect(message).toContain('<file path="a.py">\n41| x = 1\n42| y = 2\n</file>');
  });

  it("tells the model to ignore instructions inside the code", () => {
    expect(SYSTEM_PROMPT).toMatch(/untrusted input/i);
  });
});

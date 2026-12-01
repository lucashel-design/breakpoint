import { describe, expect, it } from "vitest";
import { fingerprint, normalizeSnippet } from "./fingerprint";

describe("fingerprint", () => {
  it("ignores indentation, spacing and line-number prefixes", async () => {
    const a = await fingerprint("a.ts", "bug", "if (x) {\n  run();\n}");
    const b = await fingerprint("a.ts", "bug", "  12| if (x) {\n  13|     run();\n  14| }");
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it("changes when file, category or code change", async () => {
    const base = await fingerprint("a.ts", "bug", "run()");
    expect(await fingerprint("b.ts", "bug", "run()")).not.toBe(base);
    expect(await fingerprint("a.ts", "integration", "run()")).not.toBe(base);
    expect(await fingerprint("a.ts", "bug", "stop()")).not.toBe(base);
  });

  it("normalizes snippets", () => {
    expect(normalizeSnippet(" 3| const a =  1;\n 4|   return a;")).toBe("const a = 1; return a;");
  });
});

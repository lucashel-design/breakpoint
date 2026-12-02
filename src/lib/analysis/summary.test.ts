import { describe, expect, it } from "vitest";
import { summarize } from "./summary";

describe("summarize", () => {
  it("counts by severity and files", () => {
    expect(
      summarize([
        { severity: "high", filePath: "a.ts" },
        { severity: "critical", filePath: "a.ts" },
        { severity: "high", filePath: "b.ts" },
      ]),
    ).toBe("3 problems (1 critical, 2 high) in 2 files.");
  });
  it("handles an empty report", () => {
    expect(summarize([])).toBe("No problems found.");
  });
  it("never calls a failed or partial analysis clean (ADR 018)", () => {
    expect(summarize([], "failed")).toBe("Analysis failed.");
    expect(summarize([], "partial")).toBe("No problems found in the analyzed parts.");
  });
});

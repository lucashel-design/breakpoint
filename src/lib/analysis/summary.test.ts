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
});

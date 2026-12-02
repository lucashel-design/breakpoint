import { describe, expect, it } from "vitest";
import { analyzedFilesChecker, compareProblems, titleSimilarity, type ComparableProblem } from "./compare";

let n = 0;
function p(over: Partial<ComparableProblem> = {}): ComparableProblem {
  n++;
  return {
    id: `p${n}`,
    fingerprint: `f${n}`,
    filePath: "a.ts",
    category: "bug",
    lineStart: 10,
    lineEnd: 12,
    title: "Unhandled promise rejection in fetch",
    ...over,
  };
}
const all = () => true;

describe("compareProblems", () => {
  it("matches the same fingerprint as still there", () => {
    const prev = p({ fingerprint: "same" });
    const curr = p({ fingerprint: "same", lineStart: 40, lineEnd: 41 });
    const c = compareProblems([prev], [curr], all);
    expect(c.persisting.get(curr.id)).toBe(prev);
    expect(c.fixed).toEqual([]);
    expect(c.newIds.size).toBe(0);
  });

  it("matches a problem whose snippet changed but stayed nearby (probable)", () => {
    const prev = p({ lineStart: 10, lineEnd: 12 });
    const curr = p({ lineStart: 14, lineEnd: 15 }); // different fingerprint, 2 lines away
    const c = compareProblems([prev], [curr], all);
    expect(c.persisting.get(curr.id)).toBe(prev);
  });

  it("does not match across files, categories or far lines", () => {
    const prev = [p(), p({ filePath: "b.ts" }), p({ category: "integration" })];
    const curr = [p({ lineStart: 80, lineEnd: 82 }), p({ filePath: "c.ts" }), p({ category: "dependency" })];
    const c = compareProblems(prev, curr, all);
    expect(c.persisting.size).toBe(0);
    expect(c.fixed).toHaveLength(3);
    expect(c.newIds.size).toBe(3);
  });

  it("uses each problem once and prefers the closest pair", () => {
    const prev = p({ lineStart: 10, lineEnd: 10 });
    const near = p({ lineStart: 11, lineEnd: 11 });
    const far = p({ lineStart: 14, lineEnd: 14 });
    const c = compareProblems([prev], [far, near], all);
    expect(c.persisting.get(near.id)).toBe(prev);
    expect(c.newIds).toEqual(new Set([far.id]));
  });

  it("does not pair two different problems that sit a few lines apart (real case)", () => {
    const prev = p({
      filePath: "src/lib/contact/actions.ts",
      category: "integration",
      lineStart: 78,
      lineEnd: 84,
      title: "Resend response error is never checked",
    });
    const curr = p({
      filePath: "src/lib/contact/actions.ts",
      category: "integration",
      lineStart: 80,
      lineEnd: 82,
      title: "Resend sender is the sandbox address",
    });
    const c = compareProblems([prev], [curr], all);
    expect(c.fixed).toEqual([prev]);
    expect(c.newIds).toEqual(new Set([curr.id]));
  });

  it("still pairs a reworded title about the same problem", () => {
    const prev = p({ title: "JSON.parse of localStorage is not guarded" });
    const curr = p({ title: "Unguarded JSON.parse of localStorage can crash the app", lineStart: 11 });
    expect(compareProblems([prev], [curr], all).persisting.get(curr.id)).toBe(prev);
  });

  it("does not call a problem fixed when its file was not analyzed", () => {
    const inA = p({ filePath: "a.ts" });
    const inB = p({ filePath: "b.ts" });
    const c = compareProblems([inA, inB], [], (f) => f === "a.ts");
    expect(c.fixed).toEqual([inA]);
    expect(c.notChecked).toEqual([inB]);
  });

  it("matches problems without lines (e.g. dependencies) only with each other", () => {
    const prev = p({ category: "dependency", filePath: "package.json", lineStart: null, lineEnd: null });
    const curr = p({ category: "dependency", filePath: "package.json", lineStart: null, lineEnd: null });
    expect(compareProblems([prev], [curr], all).persisting.size).toBe(1);
  });
});

describe("titleSimilarity", () => {
  it("ignores case, punctuation and filler words", () => {
    expect(titleSimilarity("The form has NO onSubmit!", "form onSubmit")).toBe(1);
    expect(titleSimilarity("Resend response error is never checked", "Resend sender is the sandbox address")).toBeLessThan(0.34);
  });
});

describe("analyzedFilesChecker", () => {
  it("uses the stored list when there is one", () => {
    const check = analyzedFilesChecker(["a.ts"], "partial");
    expect(check("a.ts")).toBe(true);
    expect(check("b.ts")).toBe(false);
  });
  it("treats old analyses without a list as complete only if ready", () => {
    expect(analyzedFilesChecker([], "ready")("x.ts")).toBe(true);
    expect(analyzedFilesChecker([], "partial")("x.ts")).toBe(false);
  });
});

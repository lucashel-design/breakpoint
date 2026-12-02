import { describe, expect, it } from "vitest";
import {
  analyzedFilesChecker,
  compareProblems,
  fileChangeChecker,
  titleSimilarity,
  type ComparableProblem,
} from "./compare";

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

  it("does not match across files or far lines", () => {
    const prev = [p(), p({ filePath: "b.ts" })];
    const curr = [p({ lineStart: 80, lineEnd: 82 }), p({ filePath: "c.ts" })];
    const c = compareProblems(prev, curr, all);
    expect(c.persisting.size).toBe(0);
    expect(c.fixed).toHaveLength(2);
    expect(c.newIds.size).toBe(2);
  });

  it("matches a problem the AI moved to another category, preferring the same category (ADR 019)", () => {
    const prev = p({ category: "security", title: "Stripe secret key exposed to the browser via NEXT_PUBLIC variable" });
    const moved = p({ category: "secret", title: "Stripe secret key is exposed to the browser through NEXT_PUBLIC_" });
    expect(compareProblems([prev], [moved], all).persisting.get(moved.id)).toBe(prev);

    const sameCategory = p({ category: "security", title: prev.title, lineStart: 13, lineEnd: 13 });
    const c = compareProblems([prev], [moved, sameCategory], all);
    expect(c.persisting.get(sameCategory.id)).toBe(prev);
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

describe("file fingerprints (ADR 019)", () => {
  const H = (c: string) => c.repeat(64);

  it("knows when a file changed, and says unknown for old analyses", () => {
    const changed = fileChangeChecker({ "a.ts": H("1"), "b.ts": H("2") }, { "a.ts": H("1"), "b.ts": H("3") });
    expect(changed("a.ts")).toBe(false);
    expect(changed("b.ts")).toBe(true);
    expect(changed("c.ts")).toBeNull();
    expect(fileChangeChecker({}, { "a.ts": H("1") })("a.ts")).toBeNull();
  });

  it("only calls a problem fixed or new when its file changed", () => {
    const gone = p({ filePath: "same.ts", title: "Missing order returns an empty 200 response" });
    const appeared = p({ filePath: "same.ts", title: "Session read from an unsigned cookie", lineStart: 90, lineEnd: 90 });
    const reallyFixed = p({ filePath: "edited.ts" });
    const reallyNew = p({ filePath: "edited.ts", title: "SQL built from user input", lineStart: 60, lineEnd: 60 });
    const changed = fileChangeChecker(
      { "same.ts": H("a"), "edited.ts": H("b") },
      { "same.ts": H("a"), "edited.ts": H("c") },
    );
    const c = compareProblems([gone, reallyFixed], [appeared, reallyNew], all, changed);
    expect(c.fixed).toEqual([reallyFixed]);
    expect(c.notReported).toEqual([gone]);
    expect([...c.newIds]).toEqual([reallyNew.id]);
    expect([...c.newlyDetectedIds]).toEqual([appeared.id]);
  });

  it("shows no fixed and no new for two runs on the same code (real case, vulnerable-shop)", () => {
    // The two production reports of 2 Dec 2026, same zip, nothing edited.
    const before: [string, string, string, number, number][] = [
      ["security", "app/actions.ts", "Server Action updates any user's email from a client-supplied id", 6, 8],
      ["security", "app/actions.ts", "Login compares plaintext passwords and has no rate limit", 10, 13],
      ["security", "app/api/orders/[id]/route.ts", "SQL injection and missing authorization on order lookup", 4, 8],
      ["security", "app/checkout/Pay.tsx", "Stripe secret key exposed to the browser via NEXT_PUBLIC variable", 8, 8],
      ["security", "app/search/page.tsx", "SQL injection and reflected XSS via search query", 5, 9],
      ["security", "app/actions.ts", "SSRF-style URL injection in shippingQuote and unchecked response shape", 15, 18],
      ["security", "app/actions.ts", "Identity read from cookie without validation in whoAmI", 21, 24],
      ["bug", "app/actions.ts", "currentUserId is async but not awaited", 21, 24],
      ["build", "app/search/page.tsx", "Import of formatPrice from a file that does not exist", 2, 3],
      ["security", "app/search/page.tsx", "Product names rendered and keyed without validation of stored data", 12, 14],
      ["bug", "app/api/orders/[id]/route.ts", "Missing order returns an empty 200 response", 7, 8],
    ];
    const after: [string, string, string, number, number][] = [
      ["security", "app/actions.ts", "updateEmail changes any user's email without an authorization check", 6, 8],
      ["security", "app/api/orders/[id]/route.ts", "Order details including card data are returned without any authentication or ownership check", 4, 8],
      ["security", "app/api/orders/[id]/route.ts", "SQL injection through the order id in the URL", 5, 7],
      ["secret", "app/checkout/Pay.tsx", "Stripe secret key is exposed to the browser through NEXT_PUBLIC_ and used in client code", 6, 9],
      ["security", "app/search/page.tsx", "SQL injection through the search query parameter q", 5, 6],
      ["security", "lib/session.ts", "Session identity is read from an unsigned, client-controlled cookie", 4, 6],
      ["security", "app/actions.ts", "Passwords are stored and compared in plain text, and login has no rate limit", 11, 12],
      ["bug", "app/actions.ts", "whoAmI calls toUpperCase on an unawaited Promise and fails for anonymous users", 21, 24],
      ["build", "app/search/page.tsx", "Import of @/lib/format points to a file that does not exist", 2, 2],
      ["security", "app/search/page.tsx", "User input is inserted as raw HTML through dangerouslySetInnerHTML", 9, 9],
      ["integration", "app/actions.ts", "shippingQuote does not check the HTTP status or timeout and assumes the response shape", 15, 17],
    ];
    const toProblems = (rows: typeof before) =>
      rows.map(([category, filePath, title, lineStart, lineEnd]) => p({ category, filePath, title, lineStart, lineEnd }));
    const hashes = Object.fromEntries(
      ["app/actions.ts", "app/api/orders/[id]/route.ts", "app/checkout/Pay.tsx", "app/search/page.tsx", "lib/session.ts"].map(
        (f, i) => [f, H(String(i))],
      ),
    );
    const previous = toProblems(before);
    const current = toProblems(after);
    const c = compareProblems(previous, current, all, fileChangeChecker(hashes, hashes));
    expect(c.fixed).toHaveLength(0);
    expect(c.newIds.size).toBe(0);
    // The AI's differences are still visible, apart.
    expect(c.notReported.length + c.newlyDetectedIds.size).toBeGreaterThan(0);
    // The Stripe key the AI moved from "security" to "secret" is the same problem.
    expect(c.persisting.get(current[3].id)).toBe(previous[3]);
  });
});

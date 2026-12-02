import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { decryptSnippet, encryptSnippet, isEncrypted, MAX_SNIPPET_CHARS } = await import("./snippets");

const ANALYSIS = "8c6f1f5e-0000-4000-8000-000000000001";
const OTHER = "8c6f1f5e-0000-4000-8000-000000000002";

describe("snippet encryption", () => {
  it("round-trips, with a different ciphertext every time", () => {
    const code = "fetch(url).then((r) => r.json()) // ação ✓";
    const a = encryptSnippet(code, ANALYSIS);
    const b = encryptSnippet(code, ANALYSIS);
    expect(isEncrypted(a)).toBe(true);
    expect(a).not.toBe(b); // random IV
    expect(a).not.toContain("fetch");
    expect(decryptSnippet(a, ANALYSIS)).toBe(code);
  });

  it("refuses a snippet moved to another analysis", () => {
    const stored = encryptSnippet("secret code", ANALYSIS);
    expect(() => decryptSnippet(stored, OTHER)).toThrow();
  });

  it("refuses a tampered value", () => {
    const stored = encryptSnippet("secret code", ANALYSIS);
    const bytes = Buffer.from(stored.slice("enc:v1:".length), "base64");
    bytes[bytes.length - 1] ^= 1;
    expect(() => decryptSnippet(`enc:v1:${bytes.toString("base64")}`, ANALYSIS)).toThrow();
  });

  it("passes legacy plain-text snippets through unchanged", () => {
    expect(decryptSnippet("console.log(1)", ANALYSIS)).toBe("console.log(1)");
  });

  it("caps the snippet and stays under the database limit", () => {
    const worst = "€".repeat(MAX_SNIPPET_CHARS + 500); // 3 bytes per character
    const stored = encryptSnippet(worst, ANALYSIS);
    expect(stored.length).toBeLessThanOrEqual(20000); // problems_snippet_size
    expect(decryptSnippet(stored, ANALYSIS)).toHaveLength(MAX_SNIPPET_CHARS);
  });
});

// The same problem must get the same fingerprint in two analyses, even if it
// moved to another line or the indentation changed (ADR 002).

export function normalizeSnippet(snippet: string): string {
  return snippet
    .split("\n")
    .map((line) => line.replace(/^\s*\d+\s*\|\s?/, "")) // "  12| code" prefixes
    .join("\n")
    .replace(/\s+/g, " ")
    .trim();
}

/** SHA-256 hex. Web Crypto exists in browsers and in Node, so this is shared. */
export async function fingerprint(
  filePath: string,
  category: string,
  snippet: string,
): Promise<string> {
  const input = [filePath, category, normalizeSnippet(snippet)].join("\u0000");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

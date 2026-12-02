import type { PreparedProject } from "@/lib/prepare/prepare";
import type { Chunk } from "./types";

// File fingerprints for the comparison (ADR 019). Computed in the browser on
// the masked content, so no secret is ever hashed. Uses Web Crypto, which
// exists in browsers and in Node.

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** path → SHA-256 of the whole file, for every prepared file. */
export async function hashProjectFiles(project: PreparedProject): Promise<Record<string, string>> {
  const entries = await Promise.all(project.files.map(async (f) => [f.path, await sha256(f.content)] as const));
  return Object.fromEntries(entries);
}

/** The hashes of the files a chunk contains (split files appear once). */
export function hashesForChunk(chunk: Chunk, all: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const f of chunk.files) if (all[f.path]) result[f.path] = all[f.path];
  return result;
}

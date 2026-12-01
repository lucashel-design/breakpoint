import { unzipSync } from "fflate";
import { LIMITS } from "./config";
import { classify } from "./filter";
import type { RawFile } from "./prepare";

/**
 * Lists the files inside a .zip. Entries rejected by the path filter, or
 * too large, are never decompressed: fflate's filter runs on the metadata.
 */
export function filesFromZip(zip: Uint8Array): RawFile[] {
  const skippedSizes = new Map<string, number>();

  const entries = unzipSync(zip, {
    filter: (entry) => {
      if (entry.name.endsWith("/")) return false; // folder entry
      const keep =
        classify(entry.name).accepted && entry.originalSize <= LIMITS.maxFileBytes;
      if (!keep) skippedSizes.set(entry.name, entry.originalSize);
      return keep;
    },
  });

  const kept: RawFile[] = Object.entries(entries).map(([path, bytes]) => ({
    path,
    size: bytes.length,
    read: () => bytes,
  }));

  // Skipped entries are still listed (never read), so the summary can count them.
  const skipped: RawFile[] = [...skippedSizes].map(([path, size]) => ({
    path,
    size,
    read: () => {
      throw new Error(`Entry ${path} was not decompressed`);
    },
  }));

  return [...kept, ...skipped];
}

export function isZip(name: string): boolean {
  return name.toLowerCase().endsWith(".zip");
}

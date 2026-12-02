import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Encryption of stored code snippets (ADR 015). Neon already encrypts the
// whole disk; this layer means a leaked database copy or backup still shows
// no code, because the key lives only in the app's environment.
//
// Format: "enc:v1:" + base64(iv | auth tag | ciphertext), AES-256-GCM.
// The analysis id is bound as associated data, so an encrypted snippet
// copied into another analysis's row fails to decrypt instead of leaking.

const PREFIX = "enc:v1:";
const IV_BYTES = 12; // the recommended nonce size for GCM
const TAG_BYTES = 16;

/** Longest snippet stored, in characters (ADR 002: short excerpts only). */
export const MAX_SNIPPET_CHARS = 4000;

let cachedKey: Buffer | null = null;

function key(): Buffer {
  if (cachedKey) return cachedKey;
  const raw = process.env.SNIPPET_ENCRYPTION_KEY;
  if (!raw) throw new Error("SNIPPET_ENCRYPTION_KEY is not set (see .env.example).");
  const decoded = Buffer.from(raw, "base64");
  if (decoded.length !== 32) {
    throw new Error("SNIPPET_ENCRYPTION_KEY must be 32 random bytes in base64 (openssl rand -base64 32).");
  }
  cachedKey = decoded;
  return decoded;
}

export function isEncrypted(stored: string): boolean {
  return stored.startsWith(PREFIX);
}

export function encryptSnippet(plain: string, analysisId: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(analysisId, "utf8"));
  const body = Buffer.concat([cipher.update(plain.slice(0, MAX_SNIPPET_CHARS), "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

/**
 * Decrypts a stored snippet. Rows written before encryption existed are
 * returned as they are until `npm run db:encrypt-snippets` converts them.
 * Throws if the value was tampered with or belongs to another analysis.
 */
export function decryptSnippet(stored: string, analysisId: string): string {
  if (!isEncrypted(stored)) return stored;
  const data = Buffer.from(stored.slice(PREFIX.length), "base64");
  const iv = data.subarray(0, IV_BYTES);
  const tag = data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAAD(Buffer.from(analysisId, "utf8"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
}

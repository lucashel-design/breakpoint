import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { actionRateLimits } from "@/db/schema";

// Per-user (or per-IP) limits for the expensive Server Actions (ADR 015).
// Better Auth limits its own /api/auth routes; these cover what it cannot
// see: starting analyses, AI calls, deletions and the sign-in action.
//
// Fixed window, stored in Postgres so every serverless instance shares the
// same counters. One atomic statement: two parallel requests can never both
// slip under the limit.

export type RateLimitRule = { max: number; windowSeconds: number };

export const RATE_LIMITS = {
  // Each analysis needs 1 start; 10 per hour is far beyond normal use.
  startAnalysis: { max: 10, windowSeconds: 60 * 60 },
  // Every call reaches the paid AI API, even one that fails and is not
  // charged in credits. 40 chunks per 10 minutes covers any real analysis.
  analyzeChunk: { max: 40, windowSeconds: 10 * 60 },
  deleteItem: { max: 30, windowSeconds: 60 },
  // Per IP: each sign-in attempt writes an OAuth state row.
  signIn: { max: 10, windowSeconds: 60 },
} satisfies Record<string, RateLimitRule>;

export type RateLimitName = keyof typeof RATE_LIMITS;

/**
 * Counts one request for `subject` (a user id or an IP) and tells whether it
 * is allowed. `retryAfterSeconds` says when the window resets.
 */
export async function consumeRateLimit(
  name: RateLimitName,
  subject: string,
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const { max, windowSeconds } = RATE_LIMITS[name];
  const t = actionRateLimits;
  const expired = sql`${t.windowStart} <= now() - make_interval(secs => ${windowSeconds})`;

  const [row] = await db
    .insert(t)
    .values({ key: `${name}:${subject}`, count: 1 })
    .onConflictDoUpdate({
      target: t.key,
      set: {
        count: sql`CASE WHEN ${expired} THEN 1 ELSE ${t.count} + 1 END`,
        windowStart: sql`CASE WHEN ${expired} THEN now() ELSE ${t.windowStart} END`,
      },
    })
    .returning({
      count: t.count,
      resetIn: sql<number>`ceil(extract(epoch from (${t.windowStart} + make_interval(secs => ${windowSeconds}) - now())))`.mapWith(Number),
    });

  return { allowed: row.count <= max, retryAfterSeconds: Math.max(1, row.resetIn) };
}

/** User-facing message for a refused request. */
export function rateLimitMessage(retryAfterSeconds: number): string {
  const minutes = Math.ceil(retryAfterSeconds / 60);
  return `Too many requests. Try again in ${minutes} minute${minutes > 1 ? "s" : ""}.`;
}

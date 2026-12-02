import "server-only";

// The client's IP, as set by the hosting platform (ADR 015). Only x-real-ip,
// which Vercel's edge always writes: x-forwarded-for can carry values the
// client sent, so a visitor could rotate fake IPs to dodge the per-IP limits
// (found by Breakpoint in its own code, ADR 021).
export const IP_HEADERS = ["x-real-ip"] as const;

export function clientIp(headers: Headers): string {
  for (const name of IP_HEADERS) {
    const value = headers.get(name)?.trim();
    if (value) return value;
  }
  return "unknown";
}

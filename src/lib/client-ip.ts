import "server-only";

// The client's IP, as set by the hosting platform (ADR 015). On Vercel,
// x-real-ip and the first x-forwarded-for entry are written by the edge
// network, which replaces any value the client sent.
export const IP_HEADERS = ["x-real-ip", "x-forwarded-for"] as const;

export function clientIp(headers: Headers): string {
  for (const name of IP_HEADERS) {
    const value = headers.get(name)?.split(",")[0]?.trim();
    if (value) return value;
  }
  return "unknown";
}

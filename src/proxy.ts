import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Optimistic check: only looks for the session cookie, without touching the
// database, to redirect signed-out visitors early. It is NOT the security
// boundary: pages and actions verify the session again with getCurrentUser().
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/analyses/:path*", "/archive/:path*", "/projects/:path*", "/core/:path*"],
};

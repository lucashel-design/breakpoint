import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

// Every Better Auth endpoint (sign-in, OAuth callback, sign-out, session)
// lives under /api/auth/*. This file hands those requests to Better Auth.
export const { GET, POST } = toNextJsHandler(auth);

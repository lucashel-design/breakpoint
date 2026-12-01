import { createAuthClient } from "better-auth/react";

// Browser-side client: starts the GitHub sign-in and signs out.
// It talks to /api/auth/* on the same origin, so no base URL is needed.
export const authClient = createAuthClient();

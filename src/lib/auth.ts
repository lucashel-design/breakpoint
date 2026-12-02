import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import { IP_HEADERS } from "@/lib/client-ip";

// Better Auth runs inside our app and stores users and sessions in our own
// Neon database (ADR 003). For now the only sign-in method is GitHub.
export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg" }),
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
    },
  },
  // Rate limits for the /api/auth routes (ADR 015), stored in Postgres so all
  // serverless instances share them. On by default in production only.
  rateLimit: {
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      // GitHub sends the user back here once per sign-in.
      "/callback/*": { window: 60, max: 10 },
    },
  },
  advanced: {
    ipAddress: { ipAddressHeaders: [...IP_HEADERS] },
  },
  // Lets Server Actions set auth cookies (must be the last plugin).
  plugins: [nextCookies()],
});

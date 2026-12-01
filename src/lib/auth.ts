import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";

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
  // Lets Server Actions set auth cookies (must be the last plugin).
  plugins: [nextCookies()],
});

import { defineConfig } from "drizzle-kit";

// drizzle-kit reads the TypeScript schema and writes SQL migrations to
// db/migrations. DATABASE_URL comes from .env.local (never committed).
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local (e.g. in CI): rely on variables already in the environment.
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./db/migrations",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
  strict: true,
  verbose: true,
});

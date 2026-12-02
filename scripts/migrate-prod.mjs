// Applies the migrations to the production database (ADR 017).
// Its URL lives only in .env.prod (git-ignored, never loaded by Next.js), so
// it never appears in the terminal history or in .env.local.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const read = (file) => (existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {});

const prod = read(".env.prod").DATABASE_URL;
if (!prod) {
  console.error("Missing DATABASE_URL in .env.prod.");
  process.exit(1);
}
// Guard: never migrate the development database by mistake.
if (prod === read(".env.local").DATABASE_URL) {
  console.error(".env.prod points to the same database as .env.local. Nothing was changed.");
  process.exit(1);
}

console.log(`Migrating production database on ${new URL(prod).host}…`);
const result = spawnSync(process.execPath, ["./node_modules/drizzle-kit/bin.cjs", "migrate"], {
  stdio: "inherit",
  // Environment variables win over .env.local in drizzle.config.ts.
  env: { ...process.env, DATABASE_URL: prod },
});
process.exit(result.status ?? 1);

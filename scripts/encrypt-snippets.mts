// One-off upgrade (ADR 015): encrypts the snippets stored before snippet
// encryption existed. Run once per database: npm run db:encrypt-snippets
// Safe to run again; already encrypted rows are skipped.
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: rely on variables already in the environment.
}

const { encryptLegacySnippets } = await import("@/lib/analysis/repository");
const count = await encryptLegacySnippets();
console.log(`Encrypted ${count} snippet${count === 1 ? "" : "s"}.`);

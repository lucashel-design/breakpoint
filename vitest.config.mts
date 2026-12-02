import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // A throwaway test key (32 zero bytes). Real keys live only in .env.local
    // and Vercel.
    env: { SNIPPET_ENCRYPTION_KEY: Buffer.alloc(32).toString("base64") },
  },
});

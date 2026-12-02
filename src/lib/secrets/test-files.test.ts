import { describe, expect, it } from "vitest";
import { isTestFile } from "./test-files";

describe("isTestFile (ADR 021)", () => {
  it("recognizes JS/TS and Python test files and folders", () => {
    for (const path of [
      "src/lib/secrets/mask.test.ts",
      "src/a.spec.tsx",
      "app/__tests__/auth.js",
      "tests/conftest.py",
      "api/test_users.py",
      "api/users_test.py",
      "e2e/login.ts",
      "src/fixtures/keys.json.ts",
    ]) {
      expect(isTestFile(path), path).toBe(true);
    }
  });

  it("does not flag ordinary source files", () => {
    for (const path of ["src/lib/auth.ts", "src/latest.ts", "contest/page.tsx", "src/testimonials.tsx", "app/protest.py"]) {
      expect(isTestFile(path), path).toBe(false);
    }
  });
});

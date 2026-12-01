import { describe, expect, it } from "vitest";
import { maskEnvFile, maskSecrets } from "./mask";

// Fake values built at runtime, so this test file never contains a string
// that secret scanners (GitHub, ours) would flag as a real key.
const fake = {
  aws: "AKIA" + "ABCDEFGHIJKLMNOP",
  github: "ghp_" + "a".repeat(36),
  stripe: "sk_live_" + "b".repeat(24),
  anthropic: "sk-ant-" + "c".repeat(40),
  openai: "sk-proj-" + "d".repeat(40),
  google: "AIza" + "e".repeat(35),
  jwt: "eyJ" + "f".repeat(20) + "." + "g".repeat(20) + "." + "h".repeat(20),
};

describe("maskSecrets", () => {
  it.each([
    ["aws-access-key", `const key = "${fake.aws}";`, fake.aws],
    ["github-token", `token: '${fake.github}'`, fake.github],
    ["stripe-key", `stripe(${JSON.stringify(fake.stripe)})`, fake.stripe],
    ["anthropic-key", `new Anthropic({ apiKey: "${fake.anthropic}" })`, fake.anthropic],
    ["openai-key", `OPENAI = "${fake.openai}"`, fake.openai],
    ["google-api-key", `maps?key=${fake.google}`, fake.google],
    ["jwt", `Authorization: Bearer ${fake.jwt}`, fake.jwt],
  ])("masks a %s", (type, code, secret) => {
    const { masked, findings } = maskSecrets(code, "src/a.ts");
    expect(masked).not.toContain(secret);
    expect(masked).toContain(`[REDACTED:${type}]`);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ type, filePath: "src/a.ts", line: 1 });
  });

  it("classifies an Anthropic key as Anthropic, not OpenAI", () => {
    const { findings } = maskSecrets(`"${fake.anthropic}"`, "a.ts");
    expect(findings.map((f) => f.type)).toEqual(["anthropic-key"]);
  });

  it("masks only the password of a database URL", () => {
    const url = "postgresql://app_user:" + "S3cretPass" + "@db.example.com/main";
    const { masked } = maskSecrets(`const url = "${url}";`, "db.ts");
    expect(masked).toContain("postgresql://app_user:[REDACTED:database-url-password]@db.example.com/main");
    expect(masked).not.toContain("S3cretPass");
  });

  it("masks hardcoded credentials in JS and Python", () => {
    const js = maskSecrets(`const password = "hunter2hunter2";`, "a.js");
    const py = maskSecrets(`API_KEY = 'q8w7e6r5t4y3'`, "a.py");
    expect(js.masked).toBe(`const password = "[REDACTED:hardcoded-credential]";`);
    expect(py.masked).toBe(`API_KEY = '[REDACTED:hardcoded-credential]'`);
  });

  it("ignores placeholders and env lookups", () => {
    const code = [
      `const password = "changeme";`,
      `const apiKey = "your-api-key";`,
      `const secret = process.env.SECRET;`,
      'const token = "${TOKEN}";',
    ].join("\n");
    const { masked, findings } = maskSecrets(code, "a.ts");
    expect(findings).toHaveLength(0);
    expect(masked).toBe(code);
  });

  it("reports the right line and a masked snippet", () => {
    const code = ["line 1", "line 2", `const k = "${fake.aws}";`, "line 4", "line 5", "line 6"].join("\n");
    const { findings } = maskSecrets(code, "a.ts");
    expect(findings[0].line).toBe(3);
    expect(findings[0].snippet).toBe(
      ["line 1", "line 2", `const k = "[REDACTED:aws-access-key]";`, "line 4", "line 5"].join("\n"),
    );
  });

  it("keeps line numbers after a multi-line private key", () => {
    const key = ["-----BEGIN RSA PRIVATE KEY-----", "MIIEow", "abc", "-----END RSA PRIVATE KEY-----"].join("\n");
    const code = `const pem = \`${key}\`;\nconst k = "${fake.aws}";`;
    const { masked, findings } = maskSecrets(code, "a.ts");
    expect(masked).not.toContain("MIIEow");
    expect(findings.map((f) => [f.type, f.line])).toEqual([
      ["private-key", 1],
      ["aws-access-key", 5],
    ]);
  });

  it("leaves clean code untouched", () => {
    const code = `export function add(a: number, b: number) {\n  return a + b;\n}`;
    expect(maskSecrets(code, "a.ts")).toEqual({ masked: code, findings: [] });
  });
});

describe("maskEnvFile", () => {
  it("masks every real value and lists the keys", () => {
    const env = ["# comment", "DATABASE_URL=postgres://x", "EMPTY=", "export API_KEY=\"abc123456\""].join("\n");
    const { masked, findings, keys } = maskEnvFile(env, ".env");
    expect(keys).toEqual(["DATABASE_URL", "EMPTY", "API_KEY"]);
    expect(masked).not.toContain("postgres://x");
    expect(masked).not.toContain("abc123456");
    expect(masked).toContain("EMPTY=");
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ type: "env-file", line: 2, severity: "medium" });
  });

  it("keeps template files as they are", () => {
    const env = "DATABASE_URL=postgres://user:pass@localhost/db";
    const { masked, findings, keys } = maskEnvFile(env, ".env.example");
    expect(masked).toBe(env);
    expect(findings).toHaveLength(0);
    expect(keys).toEqual(["DATABASE_URL"]);
  });
});

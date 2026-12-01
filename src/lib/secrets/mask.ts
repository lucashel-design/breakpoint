import { isPlaceholder, SECRET_PATTERNS, type SecretSeverity } from "./patterns";

export type SecretFinding = {
  type: string;
  label: string;
  severity: SecretSeverity;
  filePath: string;
  line: number;
  /** A few lines around the secret, already masked. */
  snippet: string;
};

export type MaskResult = {
  masked: string;
  findings: SecretFinding[];
};

const SNIPPET_CONTEXT = 2; // lines before and after

export function redactedLabel(type: string): string {
  return `[REDACTED:${type}]`;
}

/** 1-based line number of a character index. */
function lineAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

function snippetAround(text: string, line: number): string {
  const lines = text.split("\n");
  const start = Math.max(0, line - 1 - SNIPPET_CONTEXT);
  const end = Math.min(lines.length, line + SNIPPET_CONTEXT);
  return lines.slice(start, end).join("\n");
}

/**
 * Replaces every secret in `content` with [REDACTED:type] and reports where
 * each one was. Patterns run in order; each runs on the output of the
 * previous one, so a value is never masked twice.
 */
export function maskSecrets(content: string, filePath: string): MaskResult {
  let masked = content;
  const hits: Omit<SecretFinding, "snippet">[] = [];

  for (const pattern of SECRET_PATTERNS) {
    masked = masked.replace(pattern.regex, (match: string, ...rest: unknown[]) => {
      // replace() passes: match, ...groups, offset, whole string
      const offset = rest[rest.length - 2] as number;
      const secret =
        pattern.group === undefined ? match : (rest[pattern.group - 1] as string);

      if (!secret || isPlaceholder(secret)) return match;

      hits.push({
        type: pattern.type,
        label: pattern.label,
        severity: pattern.severity,
        filePath,
        line: lineAt(masked, offset),
      });

      // Keep the same number of line breaks (e.g. multi-line private keys),
      // so line numbers of later findings stay correct.
      const breaks = "\n".repeat(secret.split("\n").length - 1);
      const replacement = redactedLabel(pattern.type) + breaks;
      return pattern.group === undefined
        ? replacement
        : match.replace(secret, replacement);
    });
  }

  // Snippets are taken from the final text, so they never show a secret.
  const findings = hits
    .sort((a, b) => a.line - b.line)
    .map((hit) => ({ ...hit, snippet: snippetAround(masked, hit.line) }));

  return { masked, findings };
}

const ENV_LINE = /^(\s*(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*\s*=\s*)(.*)$/;

/**
 * .env files: every non-empty value is treated as secret, because that is
 * what they are for. Returns the variable names too (used later to compare
 * the variables the code reads with the ones that are defined).
 * Template files (.env.example, .env.sample, .env.template) keep their values.
 */
export function maskEnvFile(
  content: string,
  filePath: string,
): MaskResult & { keys: string[] } {
  const isTemplate = /\.env\.(?:example|sample|template|dist)$/i.test(filePath);
  const keys: string[] = [];
  let maskedValues = 0;
  let firstLine = 0;

  const lines = content.split("\n").map((line, i) => {
    const m = ENV_LINE.exec(line);
    if (!m) return line;
    keys.push(m[1].replace(/^\s*(?:export\s+)?/, "").replace(/\s*=\s*$/, ""));
    const value = m[2].trim().replace(/^(["'])(.*)\1$/, "$2");
    if (isTemplate || value === "" || isPlaceholder(value)) return line;
    maskedValues++;
    if (!firstLine) firstLine = i + 1;
    return `${m[1]}${redactedLabel("env-value")}`;
  });

  const masked = lines.join("\n");
  const findings: SecretFinding[] =
    maskedValues > 0
      ? [
          {
            type: "env-file",
            label: `.env file with ${maskedValues} real value${maskedValues > 1 ? "s" : ""}`,
            severity: "medium",
            filePath,
            line: firstLine,
            snippet: snippetAround(masked, firstLine),
          },
        ]
      : [];

  return { masked, findings, keys };
}

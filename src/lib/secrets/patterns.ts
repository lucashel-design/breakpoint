// Secret patterns shared by the browser (before upload) and the server
// (second check, ADR 005). Pure TypeScript: no browser or Node-only APIs.

export type SecretSeverity = "critical" | "high" | "medium";

export type SecretPattern = {
  /** Short id shown in the mask, e.g. [REDACTED:aws-access-key]. */
  type: string;
  label: string;
  severity: SecretSeverity;
  /** Must use the `g` flag. */
  regex: RegExp;
  /**
   * Index of the capture group that holds the secret itself. When omitted,
   * the whole match is masked. Used when only part of the match is secret,
   * e.g. the password inside a database URL.
   */
  group?: number;
};

// Order matters: specific providers first, generic rules last. Once a value
// is replaced by [REDACTED:...], later patterns no longer match it.
export const SECRET_PATTERNS: SecretPattern[] = [
  {
    type: "private-key",
    label: "Private key",
    severity: "critical",
    regex:
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  },
  {
    type: "aws-access-key",
    label: "AWS access key",
    severity: "critical",
    regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  },
  {
    type: "github-token",
    label: "GitHub token",
    severity: "critical",
    regex: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/g,
  },
  {
    type: "stripe-key",
    label: "Stripe secret key",
    severity: "critical",
    regex: /\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
  },
  {
    type: "anthropic-key",
    label: "Anthropic API key",
    severity: "critical",
    regex: /\bsk-ant-[A-Za-z0-9_-]{20,}/g,
  },
  {
    type: "openai-key",
    label: "OpenAI API key",
    severity: "critical",
    regex: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/g,
  },
  {
    type: "google-api-key",
    label: "Google API key",
    severity: "critical",
    regex: /\bAIza[0-9A-Za-z_-]{35}\b/g,
  },
  {
    type: "slack-token",
    label: "Slack token",
    severity: "critical",
    regex: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  },
  {
    type: "database-url-password",
    label: "Password in a database URL",
    severity: "critical",
    regex:
      /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp):\/\/[^:\s/@]+:([^@\s]+)@/g,
    group: 1,
  },
  {
    type: "jwt",
    label: "JSON Web Token",
    severity: "high",
    regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
  },
  {
    type: "hardcoded-credential",
    label: "Hardcoded credential",
    severity: "high",
    regex:
      /\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key)\b["']?\s*[:=]\s*(["'`])([^"'`\s]{8,})\1/gi,
    group: 2,
  },
];

/**
 * Values that are not real secrets: placeholders, env lookups, and values
 * already replaced by an earlier pattern ([REDACTED:...]).
 */
const PLACEHOLDER =
  /^(?:\[REDACTED:[a-z-]+\]|x+|\*+|\.{3,}|changeme|change[_-]?me|password|secret|example|test|dummy|placeholder|your[_-].*|<.*>|\$\{.*\}|\{\{.*\}\})$/i;

export function isPlaceholder(value: string): boolean {
  return PLACEHOLDER.test(value.trim());
}

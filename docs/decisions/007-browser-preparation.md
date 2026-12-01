# ADR 007 — Preparing the project in the browser

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

ADR 005 moved preparation to the browser. This ADR fixes how: reading uploads,
filtering, masking secrets and estimating cost, before anything is sent.

## Needs

1. Accept a single file, a `.zip` or a folder.
2. Skip junk (`node_modules`, `.git`, builds, images) without reading it.
3. Mask secrets before anything leaves the user's computer.
4. Keep the page responsive with large uploads.
5. Produce a summary: useful files, languages, secrets found, estimated tokens.

## Decisions

**A · Unzip with `fflate`, not JSZip.** ~8 kB vs ~100 kB, and its `filter` option
runs on entry metadata, so rejected entries are never decompressed.

**B · Run in a Web Worker** (`src/workers/prepare.worker.ts`). The page stays
responsive; the worker reads files synchronously with `FileReaderSync`.

**C · Filter rules** (`src/lib/prepare/config.ts`):
- Ignored folders: `node_modules`, `.git`, `.next`, `dist`, `build`, `coverage`,
  `.venv`, `venv`, `__pycache__` and similar.
- Accepted: `.js .jsx .mjs .cjs .ts .tsx .mts .cts .py`, `package.json`,
  `requirements.txt`, `pyproject.toml`, `.env*`.
- Limits: 300 KB per file, 1000 files, 8 MB of text. Files skipped for size or
  limits are listed to the user. Lockfiles are left out.
- Files containing a NUL byte are treated as binary and skipped.

**D · Secrets** (`src/lib/secrets/`), pure TypeScript shared with the server:
- Provider patterns: private keys, AWS, GitHub, Stripe, Anthropic, OpenAI, Google,
  Slack, JWT, and the password inside database URLs.
- Generic rule: `password|secret|api_key|token… = "value"` with 8+ characters.
- Placeholders (`changeme`, `your-…`, `${VAR}`, `<…>`) and already masked values
  are ignored.
- Every secret becomes `[REDACTED:type]` and a finding with file, line and a
  masked snippet. Multi-line secrets keep their line breaks so later line numbers
  stay correct.
- `.env` files: every real value is masked (one finding per file); variable names
  are collected for the environment variable check. Template files
  (`.env.example`, `.sample`, `.template`) are kept as they are.

**E · Tests with Vitest.** Masking is where a mistake costs most (a secret sent to an
external API), so it is covered by unit tests. The first run already caught a bug:
the generic rule re-masked values that a provider rule had masked.

**F · Token estimate:** about 4 characters per token, shown with the cost for both
modes before sending. The real usage is stored from the API response.

## Consequences

- Positive: the full project and real secrets never leave the user's computer.
- Positive: core logic (`prepareProject`, `maskSecrets`) is pure and unit-tested.
- Negative: pattern-based detection can miss unusual secrets or flag false
  positives; patterns will be tuned over time, with a test for each change.
- Drag and drop supports files and `.zip`; dropping a folder is a later improvement
  (the "Folder" button covers it now).

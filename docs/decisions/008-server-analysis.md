# ADR 008 — Server analysis with AI

- **Status:** Accepted
- **Date:** 2026-12-01

## Needs

1. Split the project into chunks that fit Haiku's cheaper tier (below 100k tokens).
2. For each chunk: check the owner, mask again, call the AI, validate, store.
3. Always get valid JSON from the AI.
4. Control costs: per-user quota and a global spending cap.
5. Protect against the analyzed code itself (prompt injection).

## Decisions

**A · Chunks of ~60k tokens, built in the browser** (`src/lib/analysis/chunks.ts`).
Riskier files first (`fetch`, `axios`, `requests`, env access, SDKs, `.env`).
`package.json`, `requirements.txt` and `pyproject.toml` travel with every chunk as
context. A file bigger than a chunk is split by lines, keeping real line numbers.

**B · Three Server Actions** (`src/app/dashboard/actions.ts`): `startAnalysis`,
`analyzeChunkAction`, `finishAnalysis`. Each one calls `getCurrentUser()` again and
validates its input with Zod. Queries live in a Data Access Layer
(`src/lib/analysis/repository.ts`) where every query is scoped by `userId`.

**C · Structured outputs.** The request sends a JSON Schema in
`output_config.format`. The answer is validated again with Zod, because a
`refusal` or `max_tokens` stop does not guarantee the schema. Invalid answers are
retried twice; the tokens of every attempt are counted. Problems pointing to files
that were not sent are dropped.

**D · Code is data.** Instructions live only in the system prompt. Code is sent
inside `<file>` tags with line numbers and is explicitly labeled untrusted. The model
has no tools: the worst a malicious file can do is degrade its own report.

**E · Fingerprint** = SHA-256 of file path + category + normalized snippet
(whitespace and line-number prefixes removed). Web Crypto, so it runs anywhere.

**F · Quota in credits, proportional to cost** (revises ADR 006, which said "deep
counts double"):

| Mode | Model | Cost per chunk | Credits per chunk |
|---|---|---|---|
| standard | Claude Haiku 5.5 | ~$0.009 | 1 |
| deep | Claude Sonnet 5.5 | ~$0.18 | 20 |

- **20 credits per user per month** (about 20 standard chunks, or 1 deep chunk),
  checked before an analysis starts. Enough for a recruiter to try the app.
- One analysis at a time per user; analyses left "processing" for 15 minutes are
  closed as `partial`.
- The database update that counts a chunk only succeeds while
  `chunks_done < chunks_total`, so a client cannot run more chunks than announced.
- **Global cap: €15/month**, set as a spend limit in the Anthropic Console. It is the
  last safety net, even if someone creates many accounts.

## Other details

- Secrets found in the browser are stored as `static` problems; their snippets are
  masked again on the server. AI snippets are masked again before storing too.
- The summary is built from the counts (`summarize()`), with no extra AI call.
- `maxDuration = 300` on the dashboard page (Server Actions run with the page's limit).

## Tests

- Fake Anthropic client: validation, retries, token counting, dropped invented files.
- Real queries on an in-memory Postgres (PGlite) with the real migration:
  ownership, credits per mode and month, chunk guard, one running analysis, duplicates.

## Consequences

- Positive: predictable cost per user and in total; the database enforces the limits.
- Negative: an AI error stops the run and the analysis becomes `partial`. Tokens of
  a failed call are not recorded yet.
- Not yet: environment variable check (code vs `.env`), comparison between analyses,
  projects UI. They come in later steps.

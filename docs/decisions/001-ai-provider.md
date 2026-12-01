# ADR 001 — AI provider

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Breakpoint analyzes JavaScript/TypeScript and Python projects and reports code,
dependencies, exposed secrets and integrations that may break them. Step 3 of the
algorithm sends masked code, in chunks, to an AI model and expects a structured
JSON report.

The app is public, with accounts and a free quota, so every analysis is paid by us.

## Needs

- Understand JavaScript/TypeScript and Python well.
- Return JSON that can be validated against a schema.
- Low cost per analysis.
- Privacy: user code must never be used to train models (need N10).
- An official TypeScript SDK.

## Options

Reference project: ~100k input tokens (code) and ~10k output tokens (report).
Prices checked on 2026-12-01 on the official pricing pages.

| Provider / model | Input / output per 1M tokens | Cost per analysis |
|---|---|---|
| Anthropic Claude Haiku 5.5 | $0.10 / $0.50 (prompts up to 100k) | ~$0.015 |
| Anthropic Claude Sonnet 5.5 | $2 / $10 | ~$0.30 |
| OpenAI gpt-5.4-mini | $0.75 / $4.50 | ~$0.12 |
| Google Gemini 3.1 Flash-Lite | $0.25 / $1.50 | ~$0.04 |
| Google Gemini 3.5 Flash | $1.50 / $9.00 | ~$0.24 |

Other facts:

- Gemini's free tier uses data to improve Google's products, which conflicts with N10.
  Only its paid tier would be acceptable.
- Anthropic and OpenAI both offer a 50% Batch API discount. On Anthropic, batch and
  prompt caching discounts can be combined.

## Decision

Use **Anthropic** with two levels:

- **Claude Haiku 5.5** as the default model. It is the cheapest option, which allows
  a generous free quota.
- **Claude Sonnet 5.5** as an optional "deep analysis" mode that costs more quota.

All AI calls go through our own adapter (`analyzeChunk()`), so the provider can be
replaced without touching the rest of the app.

## Consequences

- Positive: very low cost per analysis; a clear upgrade path for higher precision.
- Positive: the adapter keeps us free to switch provider if prices or quality change.
- Negative: Haiku-level models may miss subtle bugs. The deep mode exists for that.
- Note: Haiku 5.5 prompts over 100k tokens use a higher price tier, so chunks should
  stay below 100k tokens.
- Note: this decision was suggested by Claude (an Anthropic model). It is based only
  on verifiable facts (price and data policy), and the adapter avoids lock-in.

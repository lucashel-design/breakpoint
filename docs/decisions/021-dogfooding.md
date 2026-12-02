# ADR 021 — Dogfooding: Breakpoint analyzes itself

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

The Breakpoint repository was uploaded to Breakpoint in production (standard mode).
The report listed 14 problems in 9 files. Each one was checked by hand against the
code: what is real gets fixed, what is not is explained here.

## Real problems, fixed

| Found by Breakpoint | Fix |
|---|---|
| **The run could get stuck** (bug, high): `useRunAnalysis` had no `try/catch`; a dropped connection left the UI in "running" until a reload. | The whole run is wrapped in `try/catch/finally`; `finally` always ends it, `catch` shows a clear message (and that what was analyzed is kept). |
| **An error shown and hidden at once** (bug, medium): the chunk error was set, then the page navigated away. | A failed part no longer sets a message the user cannot see: the report already shows why parts are missing (`last_error`, ADR 018). |
| **Spoofable client IP** (security, medium): `clientIp` fell back to the first `x-forwarded-for` entry, which can carry values the client sent; rotating fake IPs would dodge the per-IP sign-in limit. | Only `x-real-ip`, which Vercel's edge always writes, for our limits and for Better Auth's. |
| **No timeout on the AI call** (integration, medium): a hung connection could hold the function until its 300 s limit. | Anthropic client timeout of 120 s. (The model's claim that SDK errors were not retried was wrong: the SDK retries connection errors, 429 and 5xx; `maxRetries: 2` is now explicit.) |
| **The same file could not be chosen twice** (bug, low): the hidden file inputs kept their value. | Inputs are cleared after reading, so a retry with the same file works. |
| **New objects every frame in the explosion** (bug, low). | Two vectors allocated once and reused. |

## False alarms that taught something

- **Five "critical secrets" in test files** (`mask.test.ts`, `prepare.test.ts`): fake keys
  that exist to test the masking. Product change: a secret found in a test file
  (`*.test.*`, `*.spec.*`, `__tests__/`, `fixtures/`, `test_*.py`…) is still reported,
  but as **low**, titled "… in a test file", with advice to use obviously fake
  values. The rule runs on the server (`isTestFile`), never trusting the browser,
  and the live scan cube uses it too.
- **Forged file hashes** (security, high) and **the rate limit counted before input
  validation** (security, medium): both only affect the attacker's own account, as
  the model itself wrote. By design (ADR 019, ADR 015); no change.
- **A race in `recordChunkDone`** (bug, medium): the model hedged its own claim. The
  read before the update only fetched the user and mode, which never change, so no
  real race existed. The function now gets them from the update's `RETURNING`
  anyway: one query less.

## Verification

101 tests pass (new: test-file detection, positive and negative cases).

## Consequences

- Breakpoint found six real defects in its own code, two of them worth a fix before
  any user hit them, and its false alarms led to a better rule for test files.

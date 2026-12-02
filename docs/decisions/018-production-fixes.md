# ADR 018 — Fixes from the first production run

- **Status:** Accepted
- **Date:** 2026-12-02

The first day in production (ADR 017) showed five problems. Each one, its cause, and
what changed.

## 1. A failed analysis looked clean

- **Seen:** a wrong `ANTHROPIC_API_KEY` made every AI call fail (401). The report then
  said "No problems found" with a ✓ next to every category, although nothing had been
  checked. A visitor would think their code was safe.
- **Change:** analyses store `last_error`, a short user-facing message (never a stack
  trace or provider detail), written when a part cannot be analyzed. The report:
  - **failed:** "Analysis failed", the reason, "nothing was checked", no Checked list;
  - **partial:** "Checked in X of Y parts" and why the rest is missing;
  - the stored summary says "Analysis failed." instead of "No problems found.".
- Unreadable AI answers now give the user a plain message; the parsing details go to
  the server logs only.

## 2. Category rules instead of a priority order

- **Seen:** the priority added in ADR 016 ("security first") moved an exposed Stripe
  key to Vulnerabilities, so the report showed "✓ Secrets · 0"; a fragile `fetch` left
  Integrations at 0; and React text rendering was reported as possible XSS.
- **Change:** the prompt now decides by rules: exposed or mishandled secrets are always
  `secret`; fragile external calls are `integration` unless an outsider controls the
  request and gains something; `security` needs a concrete attacker gain; text
  rendered by React is escaped, only raw HTML sinks are XSS; two different flaws in
  the same lines are two problems, one flaw seen from two angles is one.

## 3. Error noise in the logs: `partialPrefetching` removed

- **Seen:** every page view logged `[Better Auth] … During prerendering, fetch()
  rejects when the prerender is complete`, hiding the real 401.
- **Cause (reproduced locally):** the experimental `partialPrefetching` option makes
  Next.js run extra prerender passes with the request's cookies. Those passes read the
  session, and their database call is cancelled when the pass ends. With the option,
  one page view made **4** session queries, 2 of them cancelled; without it, 2.
- **Change:** `partialPrefetching` removed (navigation still prefetches the static
  shells of Cache Components), and the session lookup is wrapped in React `cache()`,
  so the header and the page share it: **1** session query per page view (measured).

## 4. Lighthouse desktop 60: 3D only with a real graphics card

- **Seen:** desktop performance 60, total blocking time 34 s. Lighthouse (and any
  computer without GPU acceleration) draws WebGL on the CPU (SwiftShader, llvmpipe),
  and the 3D scenes block the main thread.
- **Change:** `hasHardwareWebGL()` asks for a context with
  `failIfMajorPerformanceCaveat` and checks the renderer name. Software renderers get
  the static posters (landing) and the 2D HUD (station), exactly like phones. Real
  GPUs are unaffected.
- **Result (local production build):** desktop 100 / 100 / 100 / 100, blocking time
  30 ms; verified that Chrome on llvmpipe gets the posters and no canvas.

## 5. Text too small

- **Seen:** Lighthouse "font-size": 46 % of the mobile text was 11 px (the `hud` labels).
- **Change:** `hud` text is 12 px, the smallest size Lighthouse counts as legible.

## Verification

87 tests pass (new: failed and partial summaries, the category rules in the prompt).
Migration `0005` adds `analyses.last_error`.

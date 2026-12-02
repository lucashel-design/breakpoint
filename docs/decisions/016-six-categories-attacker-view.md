# ADR 016 — Six categories and the attacker's view

- **Status:** Accepted
- **Date:** 2026-12-02

## Need

Before publishing, the analysis was reviewed against what a developer expects from
"what can break my project". It checked four categories (bug, dependency, secret,
integration). Two gaps:

- **Syntax and build errors** were only found by chance.
- **Vulnerabilities** were not asked for at all: SQL injection, XSS, missing
  authentication, reading another user's data, SSRF and the rest of the OWASP Top 10.

The user also asked for the AI to "simulate an attack" to find breaches, and for every
analysis to run all six categories.

## Options for "simulate an attack"

| Option | Verdict |
|---|---|
| **A. Attack the running app** (scan a deployed URL) | Rejected. Breakpoint receives code, not a running app. Attacking a URL would require proving the user owns the site; without that, Breakpoint becomes a tool to attack other people's sites. |
| **B. Attacker's view on the code** (what a security auditor does in a code review) | **Chosen.** Same data we already have, no new risk, and it finds the cause in the code, which is what the developer has to fix. |

## Decision

1. **Six categories, always, in both modes:** `bug`, `dependency`, `secret`,
   `integration`, `build` (syntax, imports that do not exist, wrong aliases, certain
   type errors, server-only code in the client) and `security`. The system prompt
   tells the model to go through every category, one after the other, on every chunk,
   and to keep the most severe problem of each category when the 25-problem cap is
   reached, so one noisy category cannot hide another.
2. **The attacker's procedure** for `security`, in the prompt:
   a. find the entry points (route handlers, Server Actions, forms, webhooks, uploads);
   b. follow every value an outsider controls to where it is used (queries, HTML,
      shell, eval, file paths, outgoing requests, redirects);
   c. check what protects each entry point (authentication, owner check, validation,
      rate limit). Checklist: OWASP Top 10.
3. **Attack scenario field** (`attack_scenario`, security problems only): who attacks,
   what they do, what they gain, in two to four sentences. Shown in the report as
   "How it is attacked". Encrypted like the snippet (ADR 015).
4. **No ready-made exploits.** The model describes the attack in words and never
   writes a working payload or script. Anyone can upload any code, including code
   that is not theirs; an automatic attack kit would be a weapon. The scenario and
   the fix are what the developer needs.
5. **Project map** sent with every chunk: up to 300 file paths, entry points and
   auth files first. Without it the model sees a route in one chunk and cannot know
   that a middleware in another chunk protects it, which gives false alarms; with it,
   it can lower the severity and say what to verify. About 1–3k tokens per chunk.
6. **Build context:** `tsconfig.json` and `jsconfig.json` are now read and sent with
   `package.json`, so the model can check path aliases and strictness.
7. **Chunk order:** entry points and dangerous code (route handlers, `"use server"`,
   `dangerouslySetInnerHTML`, `eval`, SQL built from strings, cookies, passwords) now
   raise a file's risk score, so they are analyzed first.
8. **Honest coverage:** each analysis stores the categories it was checked for
   (`checked_categories`). The report lists all of them with their counts, zeros
   included ("✓ Syntax & build · 0"). Analyses made before this change keep the four
   they really had, so a report never claims a check that did not run.

## Limits (said plainly)

- Static review by a model, not a compiler and not a penetration test: it can miss
  problems and can report false positives. A real `tsc`/build and a dependency audit
  (`npm audit`) stay the developer's job; running them would mean installing and
  executing untrusted code on our servers.
- Comparing a new analysis with one made before this change shows its build and
  security problems as "New": they are new to Breakpoint, not necessarily to the code.

## Verification

86 tests pass: the JSON schema, the Zod schema and the database enum hold the same six
categories; the prompt names all six, asks for every one and forbids exploits; the
project map comes before the code and file names cannot close its tag; risky entry
points are chunked first; the map keeps auth files when capped; attack scenarios are
stored encrypted; new analyses record six categories while older ones keep four
(migration checked on PGlite with a row created before it).

A test fixture with one planted problem per category (`vulnerable-shop.zip`) is kept
in the project documents, to check real model output after deploy.

## Revision after the first real test (2026-12-02)

The `vulnerable-shop` fixture, analyzed by Claude Haiku: 10 of 11 planted problems
found, all six categories reported, clear attack scenarios without exploit code. It
also found real problems that were not planted (the payment amount set by the browser,
an unsigned identity cookie). Three adjustments:

- **Duplicates across categories.** The same code was reported twice (a crash as
  both bug and vulnerability; a fragile call as both integration and vulnerability),
  so the report said 14 problems for about 11. The prompt now asks for each problem
  once, in the category that fits best (priority: security, secret, build, bug,
  integration, dependency), with the other effect mentioned in the text.
- **Hedged build errors.** The model wrote "if lib/format.ts does not exist" although
  the project map showed it does not. The map now says whether it is complete
  (`<project_map complete="true">`, i.e. not cut at 300 paths). When it is, a missing
  import is certain and reported as high. The map now also lists files that are not
  analyzed (styles, images, data files; never `node_modules`), so an import of
  `./styles.css` cannot look missing.
- **Label:** secret problems now say "Why it is unsafe", like vulnerabilities.

Not changed: the missed `@types/pg` (missing type declarations under strict mode). It
is a narrow case; pushing the prompt toward it would add false alarms elsewhere.

## Consequences

- Positive: the report answers "can someone attack this?", not only "will it break?".
- Negative: longer answers (more output tokens per chunk) at the same credit price;
  a longer prompt; one more column per problem and per analysis.

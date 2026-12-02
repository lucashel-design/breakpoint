# ADR 011 — Comparison between analyses

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

Analyzing the same project again should tell what changed: fixed, still there, new.
ADR 006 decided the comparison is computed, not stored.

## Problems

1. **The AI is not deterministic.** The same problem can come back with a slightly
   different snippet (so another fingerprint) or shifted lines. Matching only by
   fingerprint would show it as both "fixed" and "new".
2. **Fixed or not checked?** If the new analysis is partial, or only part of the project
   was uploaded, a problem in a file that was not analyzed is not "fixed".

## Decisions

- **Two-level matching** (`src/lib/analysis/compare.ts`, pure function):
  1. *Exact*: same fingerprint.
  2. *Probable*: same file and category, line ranges within ±5 lines; closest pairs
     first, each problem used once. Problems without lines match only each other.
- **`analyses.analyzed_files`** (migration 0002): the paths analyzed in each run, never
  their content. Appended per chunk without duplicates. A previous problem in a file
  that was not analyzed is "not checked", not "fixed". Older analyses without the list
  count as complete only when `ready`.
- **Compared with** the previous `ready` or `partial` analysis of the same project.
  Failed analyses are skipped. Standalone analyses have no comparison.
- **UI:** the report shows "Since <date>: ✓ fixed · ● still there · ▲ new · ? not checked",
  tags each problem as New / Still there, and lists fixed problems in a collapsed
  section. The project timeline shows the same counts for each analysis.

## Tests

Pure tests for exact and probable matches, far lines, other files/categories, closest
pair, not-checked files, problems without lines, and legacy analyses. PGlite tests for
the path list (no duplicates) and for finding the previous analysis (skips failed,
scoped by owner). The tests also caught a SQL bug: a JS array inside a Drizzle `sql`
template becomes a tuple, so `text[]` values are built with `ARRAY[...]`.

## Revision (2026-12-02): title similarity

The first real comparison (portfolio) paired two different problems: the fixed
"Resend response error is never checked" (`actions.ts:78`) and a new "Resend sender is
the sandbox address" (`actions.ts:80`): same file, same category, two lines apart. The
fixed problem was hidden and the new one was shown as "still there".

The probable level now also requires the titles to share at least 34% of their
meaningful words (Jaccard similarity, filler words ignored). Reworded titles about the
same problem still match. A test reproduces the real case.

## Consequences

- Positive: honest comparison despite a non-deterministic model.
- Negative: the AI can still report a problem in one run and miss it in the next, which
  shows up as fixed/new noise. Sending the previous titles to the model is a possible
  future improvement (costs tokens).

# ADR 019 — Honest comparison: file fingerprints

- **Status:** Accepted
- **Date:** 2026-12-02
- **Revises:** ADR 011 (comparison)

## Need

The same `vulnerable-shop.zip`, analyzed twice with **no change to the code**,
reported "✓ 5 fixed · ▲ 5 new". The AI, not the code, had changed:

- it moved the Stripe key from Vulnerabilities to Secrets (ADR 018), and the
  comparison only matched problems of the same category;
- it split one problem ("SQL injection and missing authorization") into two;
- it did not report a minor problem the second time (normal model variation).

A visitor re-running an analysis would see fixes that never happened. Like the
"No problems found" on a failed run (ADR 018), the report must not claim what it
does not know.

## Options

| Option | Verdict |
|---|---|
| Make the AI deterministic (temperature 0, previous titles in the prompt) | Reduces the noise, cannot remove it, and costs tokens. Kept in the backlog. |
| Hide the comparison | Loses a real feature: showing progress after a real fix. |
| **Know whether each file changed** | **Chosen.** A deterministic fact, cheap, no code stored. |

## Decision

1. **File fingerprints.** The browser computes the SHA-256 of each analyzed file
   (Web Crypto, on the content with secrets already masked) and sends the hashes of
   the files in each chunk. The server keeps only hashes of files really in that
   chunk and merges them into `analyses.file_hashes` (path → hash). A hash reveals
   no code.
2. **"Fixed" and "new" need a changed file.**
   - Previous problem not found again: **fixed** if its file changed;
     **not reported this time** if the file is identical.
   - Current problem not found last time: **new** if its file changed;
     **newly detected** if the file is identical.
   - Unknown (analyses made before this change, without hashes): as before.
3. **Matching across categories.** Two problems in the same file, with nearby lines
   and similar titles, are the same problem even if the AI changed the category. A
   different category costs more than any line distance, so a same-category pair
   always wins.
4. **UI.** The badges gain "≈ N AI variation" (only when non-zero). Problems get
   "◇ Newly detected" instead of "▲ New", with a tooltip. A separate, collapsed
   section lists what was "not reported this time" and says plainly that these are
   most likely still there.

## Verification

94 tests pass. The two real production reports of the same code (11 problems each)
are a test: with identical file hashes the comparison gives **0 fixed and 0 new**,
the AI's differences appear apart, and the Stripe key moved from "security" to
"secret" is matched as the same problem.

## Consequences

- Positive: "fixed" now means the code changed, which is what a developer needs to
  trust the progress view.
- Negative: the comparison with an analysis made before this change still uses the
  old rules (no hashes to compare). The next two analyses of a project get the new
  behavior.

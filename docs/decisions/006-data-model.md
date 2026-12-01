# ADR 006 — Data model

- **Status:** Accepted
- **Date:** 2026-12-01

## Tables

Better Auth generates `user`, `session`, `account` and `verification`
(`src/db/auth-schema.ts`). Breakpoint adds three tables (`src/db/schema.ts`):

```
user ──< projects ──< analyses ──< problems
  └──────────────────────<┘   (project_id may be NULL: standalone analysis)
```

- **projects:** `id`, `user_id`, `name`, `created_at`.
  `UNIQUE (user_id, name)` and `UNIQUE (id, user_id)` (target of the composite key).
- **analyses:** `id`, `user_id` (required), `project_id` (optional), `source_name`,
  `mode` (standard | deep), `status` (processing | ready | partial | failed),
  `languages`, `chunks_total`, `chunks_done`, `input_tokens`, `output_tokens`,
  `summary`, `created_at`, `completed_at`.
- **problems:** `id`, `analysis_id`, `fingerprint`, `category`
  (bug | dependency | secret | integration), `severity` (critical | high | medium | low),
  `detected_by` (static | ai), `file_path`, `line_start`, `line_end`, `title`,
  `explanation`, `reason`, `solution`, `snippet`.

## Rules enforced by the database

| Rule | How |
|---|---|
| An analysis in a project belongs to the project's owner | `FOREIGN KEY (project_id, user_id) → projects (id, user_id)` |
| Standalone analyses are allowed | `project_id` NULL skips the check (MATCH SIMPLE) |
| No duplicate problems in one analysis | `UNIQUE (analysis_id, fingerprint)` |
| Snippets stay short | `CHECK (char_length(snippet) <= 4000)` |
| Progress is valid | `CHECK (chunks_done BETWEEN 0 AND chunks_total)` |
| Deleting a user, project or analysis deletes what hangs from it | `ON DELETE CASCADE` |

All rules were tested against the generated migration in a local Postgres (PGlite).

## Design decisions

1. **The comparison is computed, not stored.** It is a query over the fingerprints of
   two analyses; storing it would duplicate data that can go stale.
2. **The quota is computed, not stored.** Sum of `chunks_done` in the current month,
   weighted by mode. No extra table. *Revised by ADR 008: credits proportional to
   cost (standard 1, deep 20 per chunk), 20 credits per month.*
3. **Deleting a project deletes its analyses** (cascade), as promised in ADR 002.
   Turning them into standalone analyses was rejected: it goes against "delete".

## Consequences

- The database itself protects ownership and privacy rules, even if the app has a bug.
- Changes go through Drizzle migrations (`npm run db:generate`, `npm run db:migrate`).

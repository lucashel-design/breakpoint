# ADR 002 — Database and what we store

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Breakpoint stores users, projects, analyses and the problems found in each analysis:

```
User ──< Project ──< Analysis ──< Problem
  └───────────────────<┘   (an analysis may have no project)
```

## Needs

- Relational data with foreign keys.
- Coherence rule: if an analysis belongs to a project, both must have the same owner.
- Free to start and works well with Vercel (serverless).
- Small data volume: reports and short code snippets only.

## Options

| | Neon (Postgres) | Supabase (Postgres + extras) | MongoDB |
|---|---|---|---|
| Model | Relational | Relational | Documents |
| Free plan | 1 GB per project, 100 projects | 500 MB per project, 2 active projects | — |
| Inactivity | Not paused; compute sleeps and wakes in a few hundred ms | Paused after 1 week of inactivity | — |
| Known from the portfolio | Yes | No | No |

- MongoDB: rejected. Our data is made of relations, and the coherence rule is natural in SQL.
- Supabase: bundled auth is attractive, but weekly pausing is bad for a portfolio project
  that recruiters may open at any time. Auth is decided separately (next ADR).

## Decision

Use **Neon (PostgreSQL)**.

The coherence rule is a composite foreign key:

```sql
FOREIGN KEY (project_id, user_id) REFERENCES projects (id, user_id)
```

When `project_id` is NULL (standalone analysis), Postgres skips the check (MATCH SIMPLE),
which is exactly the intended behavior.

## What we store (revision of need N10)

The first version said "store only the report, never code". It was revised because a
report without the code is hard to understand.

- **We store:** for each problem, a short **snippet** around it (the relevant lines
  plus a little context, with a hard maximum of about 20 lines).
- **Snippets are stored already masked:** they come from the code after the secret scan
  (algorithm step 2), so a stored snippet never contains a real key or token.
- **We never store:** the full project, full files or the upload. Temporary files are
  deleted in step 7, even when an analysis fails.
- **User control:** deleting an analysis or a project deletes its problems and snippets
  (`ON DELETE CASCADE`). Deleting the account deletes everything.
- **Fingerprint:** computed from file path, risk type and the normalized snippet
  (whitespace and line numbers ignored), so the same problem is recognized between
  analyses even if it moved.

## Consequences

- Positive: clear reports with code in context; reliable comparison between analyses.
- Positive: free plan is far larger than what reports and snippets need.
- Negative: we now hold some user code, so the privacy text must say so clearly,
  and deletion must really work (tested).

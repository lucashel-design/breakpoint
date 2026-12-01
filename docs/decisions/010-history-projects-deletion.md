# ADR 010 — History, projects and deletion

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

Analyses were stored but there was no way to see them again, no projects and no way to
delete anything (needs N11 and N12, and the privacy promise of ADR 002).

## Decisions

**A · One page per station module** (ADR 009), all inside the `(station)` route group,
which shares the header and, later, the persistent 3D canvas:

| Route | Module | Content |
|---|---|---|
| `/dashboard` | Station | Menu of the four modules with live status |
| `/analyses/new` | Scan Bay | Upload, mode, "Save in project" |
| `/archive` | Archive | All analyses, newest first |
| `/analyses/[id]` | Archive | Report |
| `/projects`, `/projects/[id]` | Hangars | Projects and their timeline |
| `/core` | Core | Credits, privacy, sign out |

Module names, routes and the URL → module mapping live in one file
(`src/components/station/modules.ts`), reused later by the 3D camera.

**B · Projects are created inside the flow.** "Save in project": standalone, an existing
project, or a new name. `findOrCreateProject` relies on the unique `(user_id, name)`
constraint, so the same name always maps to one project. A project page links to
`/analyses/new?project=<id>` to analyze it again.

**C · Deletion: confirm → server deletes → UI reacts.** A native `<dialog>` asks for
confirmation; the Server Action deletes only rows owned by the user; the page navigates
only after `ok: true`. The 3D explosion (ADR 009) will hook in at that point.
Deleting a project deletes its analyses and problems (cascade, ADR 002).

**D · Credits ledger (new table `credit_usage`).** Credits were computed from
`analyses.chunks_done`, so deleting an analysis would have given its credits back.
Each analyzed chunk now inserts a ledger row (user, credits, time) that deletions do not
touch. The quota sums the ledger for the current month. The migration backfills the
credits already spent. The ledger holds no code. Deleting the account deletes it.

## Other details

- Design tokens from ADR 009 are now CSS variables (`@theme`), with `hud` and
  `glow-edge` utilities and HUD components (`HudPanel`, `HudButton`, `SeverityChip`).
- The header nav reads the URL (`usePathname`); with Cache Components it renders inside
  `<Suspense>` with a non-highlighted fallback (found by the production build).

## Tests

PGlite with all migrations: ledger by month, charge per mode, credits not returned after
deletion, listing scoped by owner and project, same-name project reuse, cross-user
deletion refused, project cascade.

## Consequences

- Positive: the full flow works end to end; quotas cannot be gamed by deleting.
- Negative: one more table and migration to run (`npm run db:migrate`).
- Next: comparison between analyses of a project (Step 8), then the 3D layer.

# ADR 004 — Database access

- **Status:** Accepted
- **Date:** 2026-12-01

## Needs

- TypeScript types for query results (e.g. `analysis.projectId` is `string | null`).
- Versioned migrations in Git.
- Support for the composite foreign key and `ON DELETE CASCADE` from ADR 002.
- Integration with Better Auth (ADR 003), which also needs its own tables.

## Options

| | Plain SQL (as in the portfolio) | Drizzle ORM | Prisma |
|---|---|---|---|
| Types | Written by hand | Inferred from a TS schema | Generated in an extra step |
| Migrations | Hand-written `.sql` | Generated from the schema | Generated from `schema.prisma` |
| Closeness to SQL | Total | High (`select().from().where()`) | Low (own API) |
| Better Auth | Generic adapter | Official adapter, generates the schema | Official adapter |
| Weight | None | Light | Heavier |

- Plain SQL worked for the portfolio (one table). With six or more tables, hand-written
  types drift from the real schema and cause silent bugs.
- Prisma is robust but hides SQL behind its own language.

## Decision

Use **Drizzle ORM** with the `@neondatabase/serverless` driver.

- One schema in TypeScript is the single source of truth for types and migrations.
- Composite foreign keys via `foreignKey({ columns, foreignColumns })` and
  `onDelete: "cascade"`.
- Better Auth tables are generated into the same Drizzle schema.

## Consequences

- Positive: type-safe queries, reviewable migrations, SQL-like syntax.
- Negative: one more dependency and its CLI (`drizzle-kit`) to learn.
- Raw SQL is still available (`sql` template) for anything Drizzle does not express well.

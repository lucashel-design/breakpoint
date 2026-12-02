# ADR 017 — Deployment

- **Status:** Accepted
- **Date:** 2026-12-02

## Need

Publish Breakpoint so interviewers can sign in and run analyses, without the
development setup ever touching production data or secrets.

## Decisions

1. **Hosting: Vercel** (Hobby), built from the GitHub repository on every push to
   `main`. Same platform as the portfolio.
2. **Production database: a separate Neon project** (`breakpoint-prod`), not a branch
   of the development project. A branch would copy the development data and share the
   project with it; a separate project starts empty, has its own credentials, and a
   local mistake cannot reach it. The Free plan allows many projects.
3. **One region: Frankfurt.** Neon on AWS `eu-central-1`, Vercel functions in `fra1`
   (`vercel.json`). Vercel's default is Washington (`iad1`); with the database in
   Europe every query would cross the Atlantic, and a report makes several.
4. **All production secrets are new:** `BETTER_AUTH_SECRET`, `SNIPPET_ENCRYPTION_KEY`,
   a second GitHub OAuth App whose callback is the production domain, and a separate
   Anthropic API key (`breakpoint-prod`) that can be revoked alone. The €15/month
   spending cap still covers it. Secrets live only in Vercel's environment variables.
5. **Migrations by hand, from the developer's machine:** `npm run db:migrate:prod`
   reads the production URL from `.env.prod` (git-ignored, not loaded by Next.js), so
   it never appears in the terminal history or in `.env.local`. The script refuses to
   run if `.env.prod` is missing or points to the same database as `.env.local`.
   Migrations are not run during the Vercel build: a build that changes the database
   could not be rolled back with the code.

## Environment variables (Vercel, Production)

| Variable | Value |
|---|---|
| `DATABASE_URL` | Neon `breakpoint-prod`, pooled connection string |
| `BETTER_AUTH_SECRET` | new, `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | the production URL, e.g. `https://breakpoint-lucas.vercel.app` |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | the production OAuth App |
| `ANTHROPIC_API_KEY` | the `breakpoint-prod` key |
| `SNIPPET_ENCRYPTION_KEY` | new, `openssl rand -base64 32` |

## Limits

- GitHub sign-in works on the production domain only: preview deployments have other
  URLs, which the OAuth App does not accept. Enough for a portfolio.
- Losing the production `SNIPPET_ENCRYPTION_KEY` makes stored snippets unreadable;
  keep a copy in a password manager.

## Consequences

- Positive: development and production are fully separate; one region keeps queries fast.
- Negative: a migration must be run by hand before deploying code that needs it.

# ADR 003 — Authentication

- **Status:** Accepted
- **Date:** 2026-12-01

## Needs

- Accounts for a public audience of developers.
- `user_id` must live in our own database (Neon), because projects and analyses
  reference it with foreign keys.
- Free to start; we do not want to store passwords.
- Works with Next.js 16 (`proxy.ts`).

## Options

| | Where users live | Free plan | Note |
|---|---|---|---|
| Clerk (service) | Clerk's servers | 50,000 monthly retained users per app | Needs webhooks to sync users into our DB |
| Auth.js (library) | Our DB | Open source | In maintenance mode; its team joined Better Auth (Sept 2025) |
| Better Auth (library) | Our DB | Open source | Acquired by Vercel (July 2026) |
| Neon Auth (managed Better Auth) | Our DB, `neon_auth` schema | Up to 60,000 MAU | Same API as Better Auth, operated by Neon |

## Decision

Use **Better Auth**, self-hosted inside the app, with its tables in our Neon database.

- Sign-in method: **GitHub OAuth** only, for now. No passwords stored.
- Google or email magic links (Resend) can be added later without changing the data model.

## Why

- Direct foreign keys from `projects` and `analyses` to `user`, with no sync step.
- The auth code lives in the project, so sessions and OAuth can be understood and explained.
- If we later want a managed service, Neon Auth exposes the same API, so the migration is short.

## Consequences

- Positive: no third-party user store, no extra cost, full control.
- Negative: we are responsible for keeping Better Auth updated and for configuring
  sessions and cookies correctly (checked in a security review before launch).
- Needs a GitHub OAuth App (client ID and secret in `.env.local` and Vercel env vars).

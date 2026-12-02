# ADR 015 — Security hardening before publishing

- **Status:** Accepted
- **Date:** 2026-12-02

## Need

Breakpoint goes public. Anyone on the internet can sign in, call its Server Actions
and spend real money (the Anthropic API). The common security checklist for web apps
asks five questions; this ADR answers them for Breakpoint and closes the gaps found.

## The checklist

| Question | Before | After this ADR |
|---|---|---|
| Are the API routes protected by authentication? | Yes. Every page and Server Action calls `getCurrentUser()` again; `proxy.ts` is only a fast pre-check. Every query is scoped by `userId`, and a composite foreign key stops an analysis from pointing at another user's project. | Unchanged. |
| Are passwords encrypted? | There are no passwords: sign-in is GitHub OAuth only, so there is nothing to leak or brute-force. | Unchanged. |
| Are login attempts rate-limited? | Partly. Better Auth limits its routes, but in memory: on Vercel every instance has its own memory, so the counter resets on cold starts. No limit on Server Actions. | Better Auth limits stored in Postgres. Per-user limits on the expensive Server Actions, per-IP limit on the sign-in action. |
| Are there Row Level Security (RLS) policies? | Not used. RLS is essential when the browser talks to the database directly (Supabase, Firebase). Here the browser never reaches the database: only server code does, and the Data Access Layer scopes every query by owner. | Unchanged (see below). |
| Is data encrypted? | Neon encrypts disks (AES-256) and connections (TLS). Secrets are masked in the browser and again on the server, so they are never stored. Code snippets were stored in plain text. | Snippets encrypted by the app (AES-256-GCM). |
| (Extra) HTTP security headers? | None. | CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS. |

## Decisions

### 1. Rate limiting

- **Better Auth** (`/api/auth/*`): `storage: "database"` with its `rate_limit` table.
  60 requests per minute per IP, 10 per minute on the OAuth callback. The client IP is
  read from `x-real-ip` (set by Vercel's edge, which overwrites client values).
- **Server Actions** (`src/lib/rate-limit.ts`): a fixed-window counter in the
  `action_rate_limits` table, updated with one atomic `INSERT … ON CONFLICT DO UPDATE`,
  so parallel requests cannot slip past the limit (tested).

| Action | Limit | Why |
|---|---|---|
| `startAnalysis` | 10 / hour per user | Far beyond normal use. |
| `analyzeChunkAction` | 40 / 10 min per user | Each call reaches the paid AI. A failed call costs tokens but no credits, so credits alone do not cap it. |
| delete actions | 30 / min per user | Cheap, but no reason to allow floods. |
| `signInWithGitHub` | 10 / min per IP | Each attempt writes an OAuth state row. |

- **Options rejected:** an external store (Upstash Redis): one more service and account
  for a portfolio-sized app; Postgres is already there and fast enough at this scale.
  In-memory counters: useless on serverless (the original problem).
- The last line of defence stays the €15/month spending cap in the Anthropic console.

### 2. HTTP security headers (`next.config.ts`)

- **CSP:** everything from our own origin only; no plugins (`object-src 'none'`), no
  framing (`frame-ancestors 'none'`), forms only to us and GitHub (the no-JavaScript
  sign-in posts, then redirects to GitHub), workers from our origin (upload worker).
- **Trade-off: `'unsafe-inline'` for scripts and styles.** Next.js inlines small
  bootstrap scripts. Nonces would allow them one by one, but a nonce must be new on
  every request, which makes every page dynamic and switches off the static shells of
  Cache Components (ADR 009 performance goals). The risk is low: React escapes all
  output and the app never injects raw HTML (`dangerouslySetInnerHTML` is not used).
- `upgrade-insecure-requests` was tried and removed: it broke `next start` on
  `http://localhost`, and HSTS already covers production.

### 3. Snippet encryption (`src/lib/crypto/snippets.ts`)

- **AES-256-GCM** (Node's built-in `crypto`, no dependency) with a 32-byte key in
  `SNIPPET_ENCRYPTION_KEY`, which exists only in `.env.local` and Vercel.
- Stored as `enc:v1:` + base64(IV | auth tag | ciphertext). A random 12-byte IV per
  snippet; the version prefix allows a future key rotation.
- The **analysis id is the associated data:** a snippet copied into another analysis's
  row fails to decrypt instead of leaking. Tampering also fails (GCM tag).
- Encrypted in `insertProblems` and decrypted in `getAnalysisProblems`, the only write
  and read paths. Snippets are capped at 4000 characters before encrypting; the
  database check was raised to 20 000 characters to fit the encrypted form.
- The fingerprint (ADR 011) is a SHA-256 of the normalized snippet computed before
  encryption, so the comparison keeps working.
- Rows stored before this change are read as they are and converted once with
  `npm run db:encrypt-snippets` (safe to run again).
- **What it protects:** a leaked database copy, backup or read-only credential shows
  no code. **What it does not:** someone with the app's environment variables. Losing
  the key makes stored snippets unreadable (reports still show titles and texts).
- **Cost accepted:** snippets cannot be searched with SQL. Breakpoint never does that.

### 4. RLS: not added now

Every database call is server-side, through the Data Access Layer, with one database
role. RLS would add a second barrier against a bug in a query, but every query would need
the user id set in the same transaction (`SET LOCAL`), which with the Neon HTTP driver
means wrapping each query in a transaction. Kept in the backlog as an optional second
layer.

## Verification

78 tests pass, including: snippets stored as `enc:v1:` and read back in clear, legacy
rows encrypted once, tampered or moved snippets refused, the rate limit refusing
request max + 1, separate counters per subject, and parallel requests never exceeding
the limit. In Chrome against a production build: all headers present, the landing 3D,
GSAP, fonts and the upload Web Worker run under the CSP with no violations.

## Consequences

- Positive: the public deploy cannot be flooded cheaply, a database leak exposes no
  code, and the browser refuses injected or framed content.
- Negative: one new secret to manage (`SNIPPET_ENCRYPTION_KEY`), two small tables, one
  extra query per Server Action, and `'unsafe-inline'` remains in the CSP.

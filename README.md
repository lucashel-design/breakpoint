# Breakpoint

**An AI inspection station for JavaScript/TypeScript and Python projects.** Upload a
project and Breakpoint finds the bugs, build errors, fragile integrations, exposed
secrets and security holes that can break it, each with what the code does, why it
breaks and how to fix it.

**Live:** [breakpoint-lucas.vercel.app](https://breakpoint-lucas.vercel.app) · sign in
with GitHub · 20 free credits per month

![The Breakpoint landing: a glowing cube of code modules under a beam of light](public/landing/hero.webp)

| The station menu | A report |
|---|---|
| ![The 3D station: four modules (Scan Bay, Archive, Hangars, Core) around a central eye](docs/screenshots/station.webp) | ![A report: problem counts by severity, the six checked categories and the first vulnerability](docs/screenshots/report.webp) |

![A vulnerability in detail: the code, what it does, why it is unsafe, how it is attacked and how to fix it](docs/screenshots/report-detail.webp)

## What it does

- **Six categories on every run:** bugs, dependencies, secrets, integrations, syntax &
  build, and vulnerabilities. The report lists every category that was checked, zeros
  included, so it never claims a check that did not run.
- **An attacker's view.** For security, the model finds the entry points (routes,
  Server Actions, forms), follows every value an outsider controls to where it is
  used, and checks what protects it, using the OWASP Top 10 as a checklist. Each
  vulnerability comes with **how it would be attacked**, described in words; the app
  never generates ready-to-use exploits.
- **History, projects and an honest comparison.** Analyses can belong to a project.
  Each new run is compared with the previous one: fixed, still there, new. AI output
  varies between runs, so a problem only counts as *fixed* or *new* when its file's
  SHA-256 fingerprint changed; the model's own variation is shown apart.
- **A cinematic interface.** A three.js station is the menu (Scan Bay, Archive,
  Hangars, Core), the landing is a GSAP scroll story, and deleting an item makes its
  box explode into fragments. Phones and machines without a GPU get pre-rendered
  images instead.

## How it works

```mermaid
flowchart LR
  subgraph Browser
    A[".zip or folder"] --> B["Web Worker<br/>unzip · filter · mask secrets"]
    B --> C["Chunks, riskiest files first<br/>+ project map + file hashes"]
  end
  C -- "one Server Action per chunk" --> D["Next.js on Vercel (fra1)<br/>auth · rate limit · mask again"]
  D -- "structured output (JSON schema)" --> E["Claude<br/>Haiku standard · Sonnet deep"]
  E --> D
  D -- "Zod-validated problems<br/>snippets AES-256-GCM encrypted" --> F[("Neon Postgres<br/>(Frankfurt)")]
  F --> G["Report · comparison · history"]
```

1. **The browser prepares the project** (ADR 005, 007): it unzips, skips
   dependencies, builds and binaries, and replaces secrets with `[REDACTED:type]`
   before anything is uploaded.
2. **One request per chunk** (ADR 008) keeps every call far below serverless time
   limits and lets a run finish partially instead of failing completely.
3. **The server never trusts the browser:** it checks the session and ownership,
   applies per-user rate limits, masks secrets again, and validates the model's
   answer with Zod before storing it.
4. **Only reports are stored** (ADR 002): titles, explanations and short snippets of
   at most ~20 lines, encrypted. Never the project.

## Security

| Question | Answer |
|---|---|
| Are routes and actions protected? | Every page and Server Action checks the session again; every query is scoped to its owner, and a composite foreign key stops an analysis from pointing at another user's project. |
| Passwords? | None to leak: sign-in is GitHub OAuth only (Better Auth). |
| Rate limiting? | Better Auth limits stored in Postgres (shared by all serverless instances), plus per-user limits on the expensive actions and a per-IP limit on sign-in. |
| Data encryption? | Neon encrypts disks and connections; stored code snippets and attack scenarios are also encrypted by the app with AES-256-GCM, bound to their analysis. |
| Prompt injection? | Code is sent as untrusted, fenced data; the system prompt tells the model never to follow instructions found in it, and the output must match a JSON schema. |
| HTTP headers? | Strict CSP, `frame-ancestors 'none'`, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`. |

Details and trade-offs (for example why the CSP keeps `'unsafe-inline'`) are in
[ADR 015](docs/decisions/015-security-hardening.md).

## Stack

| Area | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Cache Components, Server Actions), React 19, TypeScript |
| UI and 3D | Tailwind CSS 4, three.js with React Three Fiber, drei and postprocessing, GSAP + ScrollTrigger, Lenis |
| Data | Neon Postgres, Drizzle ORM and migrations |
| Auth | Better Auth with GitHub OAuth |
| AI | Anthropic API: Claude Haiku (standard) and Sonnet (deep), structured outputs |
| Browser preparation | fflate in a Web Worker |
| Tests | Vitest, PGlite for real-SQL repository tests (94 tests) |
| Hosting | Vercel (Frankfurt) + Neon (Frankfurt) |

**Lighthouse (production):** desktop 100 / 100 / 100 / 100, mobile 95 / 100 / 100 / 100.

## Decisions

Every important choice is written down as an Architecture Decision Record: the need,
the options, what was chosen and why. Some of the most instructive:

- [ADR 008: Server analysis with AI](docs/decisions/008-server-analysis.md): chunking, credits, prompt-injection defense.
- [ADR 011: Comparison between analyses](docs/decisions/011-comparison.md) and [ADR 019: Honest comparison](docs/decisions/019-honest-comparison.md): matching non-deterministic AI output.
- [ADR 015: Security hardening](docs/decisions/015-security-hardening.md): the checklist above, with trade-offs.
- [ADR 016: Six categories and the attacker's view](docs/decisions/016-six-categories-attacker-view.md): why the app reviews code like an auditor and does not attack live sites.
- [ADR 018: Fixes from the first production run](docs/decisions/018-production-fixes.md): five real problems found in production, their causes and fixes.

[All 19 ADRs](docs/decisions/README.md)

## Running it locally

Requirements: Node.js 22 or newer, a Neon database, a GitHub OAuth App (callback
`http://localhost:3000/api/auth/callback/github`) and an Anthropic API key.

```bash
git clone https://github.com/lucashel-design/breakpoint.git
cd breakpoint
npm install
cp .env.example .env.local   # fill in the values; each one is explained in the file
npm run db:migrate
npm run dev
```

| Script | What it does |
|---|---|
| `npm run dev` | Development server on http://localhost:3000 |
| `npm test` | All tests (Vitest; repository tests run real SQL on PGlite) |
| `npm run lint` | ESLint |
| `npm run db:migrate` | Applies the migrations to the database in `.env.local` |
| `npm run db:migrate:prod` | Applies them to production, reading the URL from `.env.prod`; refuses if it is the development database |

## Limits

Breakpoint is a code review by a language model, not a compiler and not a penetration
test: it can miss problems and can report false positives. Running the real build and
`npm audit` stays the developer's job.

---

Built by [Lucas Helfensteller Silva](https://lucas-helfensteller.vercel.app).

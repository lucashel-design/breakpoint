# ADR 005 — Upload processing

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Users upload a file, a `.zip` or a project folder. On the Vercel Hobby plan:

- A function request body above 4.5 MB fails with `413 FUNCTION_PAYLOAD_TOO_LARGE`.
- A function can run for at most 300 s.

A `.zip` with `node_modules` easily exceeds 4.5 MB, and analyzing many chunks with AI
can exceed 300 s.

## Options

| | A · All on the server | B · Browser prepares, server analyzes per chunk | C · Server + Vercel Workflow |
|---|---|---|---|
| Upload | Vercel Blob | Nothing is sent whole | Vercel Blob |
| Unzip | Server | Browser | Server |
| 300 s limit | Problem | Each chunk is a short request | Solved (durable steps) |
| Code stored temporarily | Yes (Blob) | No | Yes (Blob + workflow log) |
| Closing the tab | Continues | Stops ("partial") | Continues |

## Decision

**Option B.** The browser prepares the project; the server analyzes one chunk per request.

1. The browser unzips (`fflate`), filters (`node_modules`, `.venv`, builds, binaries),
   detects languages and masks secrets.
2. The browser estimates tokens and cost before sending anything; the user confirms.
3. It sends one chunk per request (always below 4.5 MB and well below 300 s),
   showing progress.
4. The server never trusts the browser: it masks secrets again, calls the AI,
   validates the JSON and stores the problems.

## Algorithm changes

- Steps 1–2 (prepare and cheap checks) run in the browser; the secret scan is
  repeated on the server.
- Step 7 (cleanup) almost disappears: no uploads or temporary files exist on the server.
- New analysis state: `partial`, when the user leaves before all chunks finish.
  Quota is charged only for completed chunks.

## Cost

No extra cost: `fflate` is open source and runs on the user's machine; the per-chunk
requests fit in the Hobby allowances (Active CPU 4 h/month, 1M invocations/month).
AI cost (ADR 001) is the same for every option. On Hobby, going over a limit pauses the
feature, it does not charge. Hobby is for non-commercial use: charging users later
requires the Pro plan.

## Consequences

- Positive: stronger privacy (the full project never leaves the user's computer),
  no storage to manage, no extra infrastructure.
- Negative: closing the tab interrupts the analysis. Option C is the upgrade path
  if this becomes a problem, with no database change.

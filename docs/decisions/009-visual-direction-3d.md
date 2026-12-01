# ADR 009 — Visual direction and 3D architecture

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

Breakpoint is a portfolio project for a **frontend** role, but most of its work so far
is backend (AI, database). The interface must carry the frontend side: 3D, motion and
a strong visual identity. Desktop is the main target; mobile gets a simplified version.

Reference: a scroll-driven site ("NODDAL") in electric blue on near-black: a glowing
block in space, a tunnel of boxes, a cube of modules that decouples into fragments with
HUD labels ("FRAGMENT 03/12"), a QUEUE sidebar, `[REDACTED]` text and a blue sphere.

## Concept: the Breakpoint Station

A *breakpoint* is where code stops to be inspected. The app is an inspection station
in space; the user's project is a cube of files that docks to be examined. The visual
metaphors map to real data, not decoration:

| Visual | Real data |
|---|---|
| Cube of boxes | The user's project, one box per file |
| "FRAGMENT 03/12" | Chunks being analyzed |
| QUEUE sidebar | Pipeline: PREPARE → MASK → ANALYZE → REPORT |
| `[REDACTED]` | Secret masking (ADR 007) |
| The sphere ("eye") | The AI |
| Red glow | Problem severity |

## Experience

1. **Landing (scroll story, desktop):** travel to the station while the story explains
   the product (cube, tunnel, chunks, `[REDACTED]`, the eye). Ends at "Sign in with GitHub".
2. **Dashboard = the station seen from outside: a cinematic 3D menu.** Slow camera orbit.
   Each module is a menu option and glows on hover/focus:
   - **Scan Bay** → new analysis (the user's file cube assembles and decouples)
   - **Archive** → analysis history and reports
   - **Hangars** → projects (each project is a docked container)
   - **Core** (the eye) → credits, account, the AI
3. **Opening a module:** the camera flies into it and a crisp **HTML HUD panel** opens
   on top. Closing it flies the camera back.
4. **Deleting a project or a report:** its box **explodes into fragments** (shards fly
   out, spin and fade in ~1.2 s). The explosion only plays **after the server confirms**
   the deletion; on error nothing explodes and an error is shown. A confirmation dialog
   always comes first.

## Rule: 3D for navigation, HTML for content

Menus, transitions and status are 3D. Reports, code, lists and forms are HTML panels:
sharp text, selectable, copyable and readable by screen readers.

## Architecture

- **One persistent canvas** (React Three Fiber) in the app layout, never remounted
  between routes, so camera flights are continuous.
- **The URL drives the camera:** each route maps to a camera target (`/analyses/new`
  → Scan Bay, `/projects/[id]` → Hangars…). Deep links and the Back button work;
  a shared report opens directly in its module.
- **Accessible twin:** every 3D module is also a real HTML button/link. Keyboard focus
  highlights the matching module; screen readers use the HTML.
- **Geometry in code:** boxes, rings, cylinders and light lines (instanced meshes).
  No external models; tiny download.
- **Smooth edges:** device pixel ratio up to 2 (`dpr={[1, 2]}`) and 4× multisampling on the
  post-processing render target. Without it, thin light lines and box edges look jagged
  (found while rendering the mockups).
- **Glow:** bloom post-processing with a quality budget; rendering pauses when the
  tab is hidden or the canvas is off-screen.
- **Fallbacks:** `prefers-reduced-motion` → instant cuts instead of flights, fade
  instead of explosions. Mobile (< 1024 px) and no-WebGL → a 2D HUD menu, same style.
- **Data-driven animation:** the Scan Bay cube is built from the real prepared files;
  boxes light up as their chunk finishes; critical problems glow red.

## Tokens (proposal, contrast measured on `void` #03060D)

| Token | Value | Use | Contrast |
|---|---|---|---|
| `void` | #03060D | Background (space) | — |
| `panel` | #0A1324 at ~80% + blur | HUD panels | — |
| `text` | #E8F0FF | Main text | 17.7:1 |
| `muted` | #8494B2 | Secondary text, labels | 6.6:1 |
| `blue` | #3D8BFF | Accent, active, links | 6.1:1 |
| `glow` | #6FB2FF | Light lines, bloom, focus ring | 9.2:1 |
| `critical` | #FF4D4D | Severity only | 6.2:1 |
| `high` | #FF8A3D | Severity only | 8.7:1 |
| `medium` | #FFC53D | Severity only | 12.9:1 |
| `low` | #8FA8D6 | Severity only | 8.4:1 |

All pairs pass WCAG AA (4.5:1) for normal text, also on `panel`. Warm colors are
reserved for severity, so red always means "problem".

**Typography:** Geist (Light 300 for large headlines, Regular/Medium for UI) and
Geist Mono (uppercase, letter-spaced HUD labels, code). Free, made for screens, already
supported by `next/font`.

## Consequences

- Positive: a distinctive, data-driven 3D interface that shows frontend depth
  (R3F, shaders/post-processing, GSAP, routing-driven camera, accessibility).
- Negative: much more frontend work; performance and accessibility need constant
  testing (Lighthouse, keyboard, reduced motion).
- Next: Figma mockups (landing, station menu, an open panel) before any 3D code.

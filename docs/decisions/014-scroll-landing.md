# ADR 014 — Scroll landing

- **Status:** Accepted
- **Date:** 2026-12-02

## Story

Four chapters, the reference video told with the real product:

1. **Hero:** the project cube under a beam of light. "Stop bugs before they ship."
2. **Tunnel:** the camera enters the cube and flies through the files.
   "Every file becomes a module."
3. **Fragments:** the cube decouples into chunks, one turns red; the pipeline advances
   (Prepare ✓ · Mask ✓ · ● Analyze) and `api_key = [REDACTED]` appears.
   "Split into fragments. Read by AI."
4. **Eye:** "Some things stay [REDACTED]." and Sign in with GitHub.

## How

- **One pinned section** (GSAP ScrollTrigger, `end: +=450%`, `scrub: 1.2`) and one
  GSAP timeline of length 4 (one unit per chapter) that fades the HTML chapters.
- **One number drives the 3D scene:** the timeline's progress (0 → 1), written to a
  ref in the timeline's own `onUpdate` and read every frame by `LandingScene`. The
  ScrollTrigger's `onUpdate` was not enough: with scrub the timeline keeps easing
  after the scroll stops, and the 3D froze mid-way (found in Chrome).
- Scene segments use smoothstep helpers: tunnel 0.20–0.48, fragments 0.52–0.72,
  eye 0.78–0.94. Every box group is an `InstancedMesh`; matrices are only re-uploaded
  when the explode factor changes.
- **Glow:** instance colors tint the base color only, so glowing boxes are a second
  instanced mesh with an unlit material that the bloom picks up.
- **Lenis** smooth scrolling, synced with ScrollTrigger (same pattern as the portfolio).

## Revisions after the first test (user feedback)

- **The tunnel popped in.** It now fades in while the camera approaches the cube
  (opacity follows the progress, 0.12 → 0.30) and fades out after the flight.
- **One sign-in button.** The header button was removed; sign-in lives in chapter 4.
- **Autoplay tour.** After 1.8 s at the top, the story plays itself: Lenis scrolls to
  each chapter (4.5 s, ease-in-out), pauses 2.4 s to read, and ends where the eye is
  fully open. Any wheel, touch, key or click hands control back at once. A
  "Play / Pause tour" toggle (`aria-pressed`) lets people stop and restart it, as
  WCAG 2.2.2 requires for content that moves by itself. Only in the enhanced (desktop,
  motion allowed) mode. Tested: it runs to the end, a wheel stops it, the toggle
  restarts it.

## Fallbacks

- Default markup = the four chapters **stacked**, each over a **pre-rendered WebP** of its
  3D moment (24–76 KB each, rendered from the same geometry). Used on mobile, with
  reduced motion, without WebGL and without JavaScript. Posters keep the subject in view
  when cropped (`object-position`).
- three.js, GSAP pinning and Lenis only start on desktop with motion allowed and WebGL;
  on mobile no canvas is created and three.js is not downloaded.
- All text is in the HTML from the start (SEO, screen readers); the first heading is the
  LCP element on desktop, the hero poster (priority) on mobile.

## Verification

Chrome at 1440×900 (software WebGL), six scroll positions: hero → tunnel → fragments with
the red chunk and the `[REDACTED]` tag → eye with the sign-in button; no runtime errors.
Mobile 390×844: stacked chapters, no canvas.

## Consequences

- Positive: the landing explains the product while showing 3D, scroll choreography and
  progressive enhancement.
- Negative: the landing is the heaviest page on desktop; real frame rate and Lighthouse
  must be measured on the deployed site (next step).

# ADR 020 — The live scan cube

- **Status:** Accepted
- **Date:** 2026-12-02

## Need

The analysis is the heart of Breakpoint, yet while it ran the screen showed only
a progress bar; the 3D station stayed dimmed behind it and reacted to nothing.

## Options

| Option | Verdict |
|---|---|
| A. Light up the existing decorative boxes with the progress | Easy, but the boxes mean nothing. |
| **B. Rebuild the Scan Bay cube from the project's real files** | **Chosen.** Real data that explains what is happening. |
| C. A 2D grid only | Works everywhere, loses the station. Kept as the fallback. |

## Decision

- **One box per analyzed file** (up to 512), placed in the smallest cube grid that
  holds them, filled from the top layer in analysis order, so the riskiest files
  (analyzed first, ADR 008) sit on top. A box grows with its line count (log scale).
- **States:** waiting (dark), **scanning** (breathes between blue and white, and a
  plane of light sweeps the cube), done without problems (blue, a little darker than
  the brand blue so it never outshines a problem), done with problems (the color of
  the worst severity). A box pops briefly when it gets its result. A file split over
  several chunks is done only after its last chunk; files with a masked secret start
  as critical.
- **Data flow:** `scan-map.ts` is a pure model (build, start chunk, finish chunk,
  end), unit-tested. The Server Action now also returns the worst severity per file
  of each chunk. The upload hook publishes every new state on the station event
  channel (the same pattern as the delete explosion, ADR 013), read with
  `useSyncExternalStore`, because the 3D layer lives in the layout, not in the page.
- **Staging:** during the run the Scan Bay panel shrinks to a compact progress card
  on the left, the station returns to full brightness, and the camera moves in on
  the cube. When the run ends, the colored cube stays for 1.6 s before the report
  opens.
- **Performance:** one instanced mesh with an unlit material (instance colors are
  the light; bloom makes them glow). Colors are rewritten only when the state
  changes, except the few scanning boxes that pulse.
- **Without 3D** (phones, no GPU): a grid of small squares with the same colors and a
  legend, inside the card.
- **Accessibility:** the progress text (`role="status"`) stays the source of truth;
  the cube and the grid are `aria-hidden`. With reduced motion: no pulse, sweep, pop,
  camera flight or final pause; only the colors change.

## Verification

99 tests pass (5 new for the scan model). A simulated run (60 files, 6 chunks) was
checked in Chrome frame by frame: scanning, results, the finished cube, the camera
shot beside the card; and on a phone-sized screen with reduced motion, the 2D grid.
Real frame rate must be checked on a GPU.

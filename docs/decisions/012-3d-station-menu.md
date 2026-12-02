# ADR 012 — The 3D station menu

- **Status:** Accepted
- **Date:** 2026-12-02

## Scope

First 3D step of ADR 009: a persistent canvas in the station layout, the station
(eye, rings, Scan Bay cube, Archive and Hangars hulls), a URL-driven camera,
hover/focus highlighting and the fallbacks. Not yet: landing scroll story, the cube
of real files during an analysis, the delete explosion.

## Tools

| Need | Choice | Why |
|---|---|---|
| React + three.js | @react-three/fiber 9 | Scene as React components (also used in the portfolio) |
| Helpers | @react-three/drei | `<Edges>` for glowing box outlines |
| Glow | @react-three/postprocessing | Bloom with `multisampling={4}` (smooth edges, ADR 009) |
| Camera flights | maath `easing` | Frame-by-frame damping: a route change mid-flight just steers to the new target |

## Decisions

- **Persistent canvas** (`StationBackdrop`) in `(station)/layout.tsx`, outside the content
  layer, so it is never recreated between routes.
- **The URL drives the camera.** `moduleForPath()` (shared with the header nav) gives the
  module; `shotFor()` in `three/layout.ts` gives camera position, look-at target and
  station rotation. Overview = slow orbit; a module = the station turns it to the
  front-right, leaving the left for the HTML panel. Inside a module the canvas dims to
  45% and stops taking pointer events.
- **Labels are real links in the normal React tree** (`StationLabels`): focusable,
  read by screen readers, `next/link` navigation. Each frame, `LabelProjector`
  projects a 3D anchor to screen coordinates and writes the transform only when it
  changes. Keyboard focus and mouse hover share one state, so both light the module.
  - First attempt used drei's `<Html>`: it mounts every label in a separate React root,
    and one label disappeared on remount (found in Chrome). Projecting ourselves is
    simpler and keeps React context.
- **Loading:** `next/dynamic` with `ssr: false`; three.js (~1.1 MB raw, its own chunk) is
  downloaded only when the 3D layer is enabled.
- **Enabled only** at ≥ 1024 px with WebGL. Otherwise the 2D HUD pages are unchanged.
  With the 3D menu on, the 2D module cards on `/dashboard` are hidden (CSS
  `html[data-station-3d]`) because the labels replace them.
- **Reduced motion:** no orbit; camera cuts instead of flights (damping time 0).
- **Rendering pauses** when the tab is hidden (`frameloop="never"`).
- **Instancing:** the Scan Bay file boxes are one `InstancedMesh` (one draw call).

## Verification

Chrome (software WebGL): four labels positioned on their modules, Tab focuses a label
and lights its module, Enter navigates, hover lights the Scan Bay cube, the Archive
shot turns the station correctly, no runtime errors. Real frame rate must be checked on
a GPU (the user's Mac); software rendering is not representative.

## Consequences

- Positive: a cinematic, keyboard-accessible 3D menu that keeps URLs and the Back button.
- Negative: the label anchors are hand-placed; new modules need an anchor and a shot.

## Revision: closing a module (2026-12-02, user feedback)

- **Need:** with a module open, clicking anywhere outside its panels should close it
  and fly back to the station.
- **How:** on module pages the 3D layer adds a full-screen "close area" behind the HUD.
  The HUD only catches clicks on its own panels (`html[data-station-3d]` CSS), so a
  click on empty space lands on the close area and navigates to `/dashboard`, and the
  camera flies back as usual (the URL drives the camera). The cursor becomes
  `zoom-out` there as a hint. **Esc** does the same for keyboard users.
- **Never closes when it would lose something or surprise:** during a delete
  explosion, under an open dialog (Esc closes the dialog first), while typing in a
  field (Esc only), and while a module is busy. The Scan Bay marks itself busy
  (`data-station-busy`) from the moment a project is being prepared until the page
  changes, so a prepared upload or a running analysis is never thrown away by a
  stray click.
- Only with the 3D layer on (desktop + WebGL). On mobile there is no station to go
  back to; the nav does that job.
- **Verified in Chrome:** a click in a gutter or between panels returns to the
  station; clicks inside panels, Esc in a field, Esc with a dialog open, and any
  click while an upload is prepared do not.

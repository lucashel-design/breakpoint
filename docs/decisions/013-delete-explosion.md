# ADR 013 — Delete explosion

- **Status:** Accepted
- **Date:** 2026-12-02

## Decision

When a report or a project is deleted, the box of its station module (Archive for a
report, Hangars for a project) explodes into fragments, then the page navigates.

Sequence: confirm dialog → Server Action deletes → **only if `ok: true`** → the HUD
fades out (`html[data-station-exploding]`) and the 3D layer comes to full opacity →
explosion (~1.2 s) → navigation → the station layer removes the flag on the new route.
If the deletion fails, nothing explodes and the error stays in the dialog.

## How

- **Event bridge** (`three/stationEvents.ts`): `playExplosion(module)` returns a promise.
  The 3D scene registers a listener while mounted; without it (mobile, no WebGL) the
  promise resolves at once, so the 2D behavior is unchanged. With reduced motion the
  scene resolves at once too.
- **Fragments** (`three/Explosion.tsx`): 64 chips in one `InstancedMesh` (one draw
  call) with skewed sizes (many small, a few larger), plus 600 glowing dust particles in
  two point layers of different sizes (additive blending) that linger slightly longer
  than the chips. Ease-out travel, spin, fade and a short light flash. Deterministic per
  seed. (First version had only 48 larger shards; the user asked for smaller, varied
  pieces with a dusty look.)
- The module box hides during the blast and **rebuilds itself** afterwards: the module
  still exists, only one item was deleted.

## Verification

Checked in Chrome in slow motion (8×), because screenshots in software WebGL are slower
than the real animation: shards fly out, fade, the box rebuilds, the promise resolves.

## Consequences

- Positive: a memorable, honest effect (it never plays for a failed deletion).
- Negative: deletion takes ~1.2 s longer on desktop; acceptable for a rare action.

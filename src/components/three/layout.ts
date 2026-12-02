import type { ModuleId } from "@/components/station/modules";

// Geometry of the station and where the camera goes for each route (ADR 012).
// Pure data: the scene reads it, and so could tests or other views.

export const RING_RADIUS = 4.2;

/** Angle of each satellite module on the ring. The Core is the eye at the center. */
export const MODULE_ANGLES: Record<Exclude<ModuleId, "core">, number> = {
  scan: 0.15,
  archive: 0.15 + (Math.PI * 2) / 3,
  hangars: 0.15 + (Math.PI * 4) / 3,
};

export type Vec3 = [number, number, number];

export type CameraShot = {
  position: Vec3;
  target: Vec3;
  /** Station rotation (Y) for this shot; null = slow free orbit. */
  stationRotation: number | null;
};

/** Overview: the whole station, slowly orbiting (the 3D menu). */
const OVERVIEW: CameraShot = { position: [0, 3.2, 12.5], target: [0, -0.2, 0], stationRotation: null };

/**
 * Turns the station so a module faces the camera, slightly to the right,
 * leaving the left side of the screen for the HTML panel.
 * Rotating by θ moves a point at angle a to angle a − θ; "front" is π/2.
 */
function facing(angle: number): number {
  return angle - (Math.PI / 2 - 0.45);
}

/**
 * During an analysis (ADR 020): closer to the Scan Bay cube, which sits right
 * of the compact progress card.
 */
export function scanShot(): CameraShot {
  const base = shotFor("scan");
  const [x, , z] = base.target;
  const cx = x + 1.2; // the cube itself (the module shot aims left of it)
  return { position: [cx - 3.4, 1.6, z + 5.6], target: [cx - 1.9, 0.05, z], stationRotation: base.stationRotation };
}

export function shotFor(module: ModuleId | null): CameraShot {
  if (module === null) return OVERVIEW;
  if (module === "core") return { position: [1.4, 0.8, 5.2], target: [0, 0, 0], stationRotation: 0.2 };
  const θ = facing(MODULE_ANGLES[module]);
  // Module position after the rotation (on the ring, in front-right).
  const a = MODULE_ANGLES[module] - θ;
  const x = Math.cos(a) * RING_RADIUS;
  const z = Math.sin(a) * RING_RADIUS;
  return { position: [x - 2.6, 2.0, z + 6.8], target: [x - 1.2, 0.1, z], stationRotation: θ };
}

"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Edges } from "@react-three/drei";
import * as THREE from "three";
import type { ScanFile, ScanState } from "@/lib/analysis/scan-map";

// The live scan in 3D (ADR 020): one box per real file, in the order the
// analysis visits them. Colors from the design tokens (ADR 009).
const WAITING = new THREE.Color("#132a57");
const SCANNING_LOW = new THREE.Color("#6fb2ff");
const SCANNING_HIGH = new THREE.Color("#ffffff");
// A little darker than the brand blue: clean files should not outshine problems.
const CLEAN = new THREE.Color("#2b64c8");
const SEVERITY = {
  critical: new THREE.Color("#ff4d4d"),
  high: new THREE.Color("#ff8a3d"),
  medium: new THREE.Color("#ffc53d"),
  low: new THREE.Color("#8fa8d6"),
} as const;
const GLOW = new THREE.Color("#6fb2ff");
const ICE = new THREE.Color("#cfe3ff");

/** Inner size of the cube, inside its 2.1 frame. */
const SPAN = 1.8;

type Slot = { position: THREE.Vector3; size: number };

/**
 * Places n boxes in the smallest cube grid that holds them, filled from the
 * top front layer down, so the riskiest files (analyzed first) sit on top.
 * A box's size grows with its line count (log scale).
 */
export function layoutScanCube(files: Pick<ScanFile, "lines">[]): Slot[] {
  const side = Math.max(1, Math.ceil(Math.cbrt(files.length)));
  const step = SPAN / side;
  return files.map((file, i) => {
    const y = side - 1 - Math.floor(i / (side * side));
    const rest = i % (side * side);
    const z = side - 1 - Math.floor(rest / side);
    const x = rest % side;
    const weight = Math.min(1, Math.log10(Math.max(file.lines, 1)) / 3); // 1000+ lines = full size
    return {
      position: new THREE.Vector3((x - (side - 1) / 2) * step, (y - (side - 1) / 2) * step, (z - (side - 1) / 2) * step),
      size: step * (0.35 + 0.35 * weight),
    };
  });
}

function baseColor(file: ScanFile, target: THREE.Color): THREE.Color {
  if (file.status === "waiting") return target.copy(WAITING);
  if (file.status === "scanning") return target.copy(SCANNING_LOW);
  return target.copy(file.severity ? SEVERITY[file.severity] : CLEAN);
}

export function ScanCube({ scan, reducedMotion }: { scan: ScanState; reducedMotion: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const beam = useRef<THREE.Mesh>(null);
  const slots = useMemo(() => layoutScanCube(scan.files), [scan.files]);
  // A short "pop" when a file gets its result; one value per box.
  const pops = useRef<Float32Array>(new Float32Array(0));
  const previous = useRef<ScanFile[]>([]);
  const scanning = scan.files.some((f) => f.status === "scanning");

  // Colors and pops change only when the scan state changes (once per chunk).
  useLayoutEffect(() => {
    const instanced = mesh.current;
    if (!instanced) return;
    if (pops.current.length !== scan.files.length) pops.current = new Float32Array(scan.files.length);
    const color = new THREE.Color();
    scan.files.forEach((file, i) => {
      instanced.setColorAt(i, baseColor(file, color));
      const before = previous.current[i];
      if (!reducedMotion && before && before.status !== "done" && file.status === "done") pops.current[i] = 1;
    });
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
    previous.current = scan.files;
  }, [scan.files, reducedMotion]);

  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const scale = useMemo(() => new THREE.Vector3(), []);
  const pulse = useMemo(() => new THREE.Color(), []);
  const identity = useMemo(() => new THREE.Quaternion(), []);

  useFrame((state, delta) => {
    const instanced = mesh.current;
    if (!instanced) return;
    const t = state.clock.elapsedTime;
    let colorsChanged = false;

    scan.files.forEach((file, i) => {
      const pop = pops.current[i] ?? 0;
      if (pop > 0) pops.current[i] = Math.max(0, pop - delta * 2.5);
      const s = slots[i].size * (1 + 0.35 * (pops.current[i] ?? 0));
      matrix.compose(slots[i].position, identity, scale.set(s, s, s));
      instanced.setMatrixAt(i, matrix);

      // Boxes being analyzed breathe between blue and white.
      if (file.status === "scanning" && !reducedMotion) {
        const k = 0.5 + 0.5 * Math.sin(t * 6 + i * 0.7);
        instanced.setColorAt(i, pulse.copy(SCANNING_LOW).lerp(SCANNING_HIGH, k));
        colorsChanged = true;
      }
    });
    instanced.instanceMatrix.needsUpdate = true;
    if (colorsChanged && instanced.instanceColor) instanced.instanceColor.needsUpdate = true;

    // A plane of light sweeps the cube while files are being analyzed.
    if (beam.current) {
      beam.current.visible = scanning && !reducedMotion;
      beam.current.position.y = Math.sin(t * 1.6) * (SPAN / 2);
    }
  });

  return (
    <group>
      {/* Unlit material: instance colors are the light, and bloom makes them glow. */}
      <instancedMesh key={scan.files.length} ref={mesh} args={[undefined, undefined, scan.files.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <mesh ref={beam} rotation-x={-Math.PI / 2} visible={false}>
        <planeGeometry args={[2.05, 2.05]} />
        <meshBasicMaterial
          color={GLOW}
          transparent
          opacity={0.18}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <mesh>
        <boxGeometry args={[2.1, 2.1, 2.1]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        <Edges color={scanning ? ICE : GLOW} />
      </mesh>
    </group>
  );
}

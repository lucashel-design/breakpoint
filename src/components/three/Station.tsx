"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Edges } from "@react-three/drei";
import { easing } from "maath";
import * as THREE from "three";
import type { ModuleId } from "@/components/station/modules";
import { MODULE_ANGLES, RING_RADIUS } from "./layout";
import { useStation } from "./useStationHover";
import { Explosion } from "./Explosion";
import { onExplode, useScanState, type ExplodableModule } from "./stationEvents";
import { ScanCube } from "./ScanCube";

// Colors from the design tokens (ADR 009).
const BLUE = new THREE.Color("#3d8bff");
const GLOW = new THREE.Color("#6fb2ff");
const ICE = new THREE.Color("#cfe3ff");
const HULL = new THREE.Color("#0a1530");

type Props = {
  active: ModuleId | null;
  reducedMotion: boolean;
};

/** The whole station: the eye (Core) in the center and three modules on a ring. */
export function Station({ active, reducedMotion }: Props) {
  const [blast, setBlast] = useState<{ module: ExplodableModule; seed: number; done: () => void } | null>(null);

  // Deleting a report or a project asks for an explosion (ADR 013). With
  // reduced motion there is none: the UI simply continues.
  useEffect(
    () =>
      onExplode((module) =>
        reducedMotion
          ? Promise.resolve()
          : new Promise<void>((resolve) => setBlast({ module, seed: Date.now() % 100000, done: resolve })),
      ),
    [reducedMotion],
  );

  return (
    <group>
      <Eye active={active === "core"} />
      <Ring radius={RING_RADIUS} thickness={0.05} intensity={0.9} />
      <Ring radius={RING_RADIUS * 0.62} thickness={0.035} intensity={0.6} />
      {(Object.keys(MODULE_ANGLES) as (keyof typeof MODULE_ANGLES)[]).map((id) => (
        <Satellite
          key={id}
          id={id}
          angle={MODULE_ANGLES[id]}
          dimmed={active !== null && active !== id}
          reducedMotion={reducedMotion}
          blast={blast?.module === id ? blast : null}
          onBlastEnd={() => {
            blast?.done();
            setBlast(null);
          }}
        />
      ))}
      {/* Points the HTML labels follow (see StationLabels). */}
      <Anchor id="core" position={[0, 1.75, 0]} />
      {(Object.keys(MODULE_ANGLES) as (keyof typeof MODULE_ANGLES)[]).map((id) => (
        <Anchor
          key={id}
          id={id}
          position={[Math.cos(MODULE_ANGLES[id]) * RING_RADIUS, 1.55, Math.sin(MODULE_ANGLES[id]) * RING_RADIUS]}
        />
      ))}
    </group>
  );
}

function Ring({ radius, thickness, intensity }: { radius: number; thickness: number; intensity: number }) {
  return (
    <mesh rotation-x={Math.PI / 2}>
      <torusGeometry args={[radius, thickness, 12, 160]} />
      <meshStandardMaterial color={HULL} emissive={GLOW} emissiveIntensity={intensity} />
    </mesh>
  );
}

/** The Core: the AI's eye. */
function Eye({ active }: { active: boolean }) {
  const { hovered, setHovered } = useStation();
  const lit = active || hovered === "core";
  const iris = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    if (!iris.current) return;
    // The eye slowly follows the pointer: alive, but not distracting.
    easing.dampE(iris.current.rotation, [-state.pointer.y * 0.25, state.pointer.x * 0.35, 0], 0.4, delta);
  });

  return (
    <group
      ref={iris}
      onPointerOver={(e) => (e.stopPropagation(), setHovered("core"))}
      onPointerOut={() => setHovered(null)}
    >
      <mesh>
        <sphereGeometry args={[1.25, 64, 64]} />
        <meshStandardMaterial color="#0d2b66" emissive={BLUE} emissiveIntensity={lit ? 0.45 : 0.22} metalness={0.3} roughness={0.35} />
      </mesh>
      <mesh position-z={1.27}>
        <circleGeometry args={[0.78, 64]} />
        <meshBasicMaterial color="#04102a" />
      </mesh>
      {[0, 1, 2, 3, 4].map((k) => (
        <mesh key={k} position-z={1.28}>
          <ringGeometry args={[0.27 + k * 0.1, 0.3 + k * 0.1, 64]} />
          <meshBasicMaterial color={k === 0 ? ICE : GLOW} transparent opacity={(lit ? 1 : 0.85) - k * 0.15} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** One module on the ring: Scan Bay is a cube of files, the others are hulls. */
function Satellite({
  id,
  angle,
  dimmed,
  reducedMotion,
  blast,
  onBlastEnd,
}: {
  id: "scan" | "archive" | "hangars";
  angle: number;
  dimmed: boolean;
  reducedMotion: boolean;
  blast: { seed: number } | null;
  onBlastEnd: () => void;
}) {
  const { hovered, setHovered } = useStation();
  const group = useRef<THREE.Group>(null);
  const lit = hovered === id;
  const position: [number, number, number] = [Math.cos(angle) * RING_RADIUS, 0.2, Math.sin(angle) * RING_RADIUS];

  useFrame((_, delta) => {
    if (!group.current) return;
    if (blast) {
      // The box vanishes at once; the fragments take its place.
      group.current.scale.setScalar(0.001);
      return;
    }
    const scale = lit ? 1.08 : 1;
    // After a blast the box rebuilds itself: the module still exists.
    if (reducedMotion) group.current.scale.setScalar(scale);
    else easing.damp3(group.current.scale, [scale, scale, scale], group.current.scale.x < 0.5 ? 0.5 : 0.15, delta);
  });

  return (
    <group position={position}>
      {/* Arm to the center */}
      <mesh position={[-position[0] / 2, -0.2, -position[2] / 2]} rotation-y={-angle + Math.PI / 2}>
        <boxGeometry args={[0.05, 0.05, RING_RADIUS]} />
        <meshBasicMaterial color={GLOW} transparent opacity={0.35} toneMapped={false} />
      </mesh>
      <group
        ref={group}
        rotation-y={-angle - Math.PI / 2}
        onPointerOver={(e) => (e.stopPropagation(), setHovered(id))}
        onPointerOut={() => setHovered(null)}
      >
        {id === "scan" ? (
          <ScanBay lit={lit} dimmed={dimmed} reducedMotion={reducedMotion} />
        ) : (
          <Hull id={id} lit={lit} dimmed={dimmed} />
        )}
      </group>
      {blast && <Explosion key={blast.seed} seed={blast.seed} onDone={onBlastEnd} />}
    </group>
  );
}

function Hull({ id, lit, dimmed }: { id: "archive" | "hangars"; lit: boolean; dimmed: boolean }) {
  const size: [number, number, number] = id === "archive" ? [1.9, 1.5, 1.5] : [1.7, 1.1, 1.3];
  const glow = lit ? 0.35 : dimmed ? 0.05 : 0.12;
  return (
    <group>
      <mesh>
        <boxGeometry args={size} />
        <meshStandardMaterial color={HULL} emissive={BLUE} emissiveIntensity={glow} metalness={0.7} roughness={0.35} />
        <Edges color={lit ? ICE : GLOW} />
      </mesh>
      {/* Light strips on the front face */}
      {[1, 2, 3, 4].map((k) => (
        <mesh key={k} position={[0, -size[1] / 2 + (size[1] * k) / 5, size[2] / 2 + 0.01]}>
          <boxGeometry args={[size[0] * 0.75, 0.03, 0.01]} />
          <meshBasicMaterial color={GLOW} transparent opacity={lit ? 1 : 0.5} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Deterministic pseudo-random layout of the file boxes (same on every render). */
function makeFileBoxes() {
  const out: { p: THREE.Vector3; h: number; e: number }[] = [];
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const n = 4;
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++)
      for (let z = 0; z < n; z++) {
        if (rnd() < 0.3) continue;
        out.push({
          p: new THREE.Vector3((x - 1.5) * 0.42, (y - 1.5) * 0.42, (z - 1.5) * 0.42),
          h: 0.4 + rnd() * 0.6,
          e: rnd(),
        });
      }
  return out;
}

const FILE_BOXES = makeFileBoxes();

/** Scan Bay: the decorative cube, or the real files while an analysis runs (ADR 020). */
function ScanBay({ lit, dimmed, reducedMotion }: { lit: boolean; dimmed: boolean; reducedMotion: boolean }) {
  const scan = useScanState();
  return scan ? (
    <ScanCube scan={scan} reducedMotion={reducedMotion} />
  ) : (
    <FileCube lit={lit} dimmed={dimmed} />
  );
}

/** Scan Bay: a cube of small boxes ("files") inside a glowing frame. */
function FileCube({ lit, dimmed }: { lit: boolean; dimmed: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);

  // Instancing: one draw call for every file box.
  useLayoutEffect(() => {
    const instanced = mesh.current;
    if (!instanced) return;
    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    FILE_BOXES.forEach((b, i) => {
      m.compose(b.p, new THREE.Quaternion(), new THREE.Vector3(1, b.h, 1));
      instanced.setMatrixAt(i, m);
      instanced.setColorAt(i, color.copy(b.e > 0.8 ? ICE : BLUE));
    });
    instanced.instanceMatrix.needsUpdate = true;
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh ref={mesh} args={[undefined, undefined, FILE_BOXES.length]}>
        <boxGeometry args={[0.34, 0.34, 0.34]} />
        <meshStandardMaterial
          color={HULL}
          emissive={BLUE}
          emissiveIntensity={lit ? 0.9 : dimmed ? 0.15 : 0.45}
          metalness={0.5}
          roughness={0.4}
        />
      </instancedMesh>
      <mesh>
        <boxGeometry args={[2.1, 2.1, 2.1]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        <Edges color={lit ? ICE : GLOW} />
      </mesh>
    </group>
  );
}

function Anchor({ id, position }: { id: ModuleId; position: [number, number, number] }) {
  const { registerAnchor } = useStation();
  return <object3D position={position} ref={(o: THREE.Object3D | null) => registerAnchor(id, o)} />;
}

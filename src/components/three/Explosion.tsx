"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const DURATION = 1.2; // seconds
const SHARDS = 64;
const DUST = 600; // tiny glowing particles: the "dust" of the explosion

type Shard = { dir: THREE.Vector3; speed: number; spin: THREE.Vector3; size: number; hot: boolean };

function makeShards(seedStart: number): Shard[] {
  let seed = seedStart;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: SHARDS }, () => ({
    dir: new THREE.Vector3(rnd() - 0.5, rnd() - 0.35, rnd() - 0.5).normalize(),
    speed: 1.5 + rnd() * 3.5,
    spin: new THREE.Vector3(rnd() * 8 - 4, rnd() * 8 - 4, rnd() * 8 - 4),
    // Skewed sizes: many small chips, a few larger pieces.
    size: 0.03 + Math.pow(rnd(), 3) * 0.22,
    hot: rnd() < 0.2,
  }));
}

type Dust = { start: Float32Array; dir: Float32Array; speed: Float32Array };

/** Two dust layers with different point sizes give a varied, powdery look. */
function makeDust(seedStart: number, count: number): Dust {
  let seed = seedStart;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const start = new Float32Array(count * 3);
  const dir = new Float32Array(count * 3);
  const speed = new Float32Array(count);
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    // Start inside the box volume, fly outward.
    start.set([(rnd() - 0.5) * 1.6, (rnd() - 0.5) * 1.2, (rnd() - 0.5) * 1.4], i * 3);
    v.set(rnd() - 0.5, rnd() - 0.45, rnd() - 0.5).normalize();
    dir.set([v.x, v.y, v.z], i * 3);
    speed[i] = 0.6 + Math.pow(rnd(), 2) * 4;
  }
  return { start, dir, speed };
}

/**
 * Fragments flying out of a deleted box: one InstancedMesh (one draw call),
 * decelerating, spinning and fading, plus a short flash of light.
 * Calls onDone once, when the animation ends.
 */
export function Explosion({ seed, onDone }: { seed: number; onDone: () => void }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const material = useRef<THREE.MeshStandardMaterial>(null);
  const flash = useRef<THREE.PointLight>(null);
  const started = useRef<number | null>(null);
  const finished = useRef(false);
  const shards = useMemo(() => makeShards(seed), [seed]);
  const fine = useMemo(() => makeDust(seed + 1, DUST * 0.75), [seed]);
  const coarse = useMemo(() => makeDust(seed + 2, DUST * 0.25), [seed]);
  const fineGeo = useMemo(() => dustGeometry(fine), [fine]);
  const coarseGeo = useMemo(() => dustGeometry(coarse), [coarse]);
  const fineMat = useRef<THREE.PointsMaterial>(null);
  const coarseMat = useRef<THREE.PointsMaterial>(null);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  // Reused every frame: no new objects per chip per frame (ADR 021).
  const p = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);

  useLayoutEffect(() => {
    const c = new THREE.Color();
    shards.forEach((s, i) => mesh.current?.setColorAt(i, c.set(s.hot ? "#cfe3ff" : "#3d8bff")));
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [shards]);

  useFrame((state) => {
    const instanced = mesh.current;
    if (!instanced || finished.current) return;
    started.current ??= state.clock.elapsedTime;
    const t = Math.min((state.clock.elapsedTime - started.current) / DURATION, 1);
    // Ease-out: fast at first, then drifting.
    const travel = 1 - Math.pow(1 - t, 3);

    shards.forEach((s, i) => {
      p.copy(s.dir).multiplyScalar(s.speed * travel);
      e.set(s.spin.x * t, s.spin.y * t, s.spin.z * t);
      q.setFromEuler(e);
      const scale = s.size * (1 - t * 0.6);
      m.compose(p, q, sc.set(scale, scale, scale));
      instanced.setMatrixAt(i, m);
    });
    instanced.instanceMatrix.needsUpdate = true;
    moveDust(fineGeo, fine, travel);
    moveDust(coarseGeo, coarse, travel);
    if (material.current) material.current.opacity = 1 - t;
    // Dust lingers a little longer than the chips, then fades.
    const dustAlpha = Math.max(0, 1 - Math.pow(t, 1.6));
    if (fineMat.current) fineMat.current.opacity = dustAlpha;
    if (coarseMat.current) coarseMat.current.opacity = dustAlpha * 0.8;
    if (flash.current) flash.current.intensity = 80 * Math.max(0, 1 - t * 4);

    if (t >= 1) {
      finished.current = true;
      onDone();
    }
  });

  return (
    <group>
      <instancedMesh ref={mesh} args={[undefined, undefined, SHARDS]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          ref={material}
          color="#0a1530"
          emissive="#6fb2ff"
          emissiveIntensity={1.4}
          transparent
          toneMapped={false}
        />
      </instancedMesh>
      <points geometry={fineGeo} frustumCulled={false}>
        <pointsMaterial
          ref={fineMat}
          color="#9fc4ff"
          size={0.035}
          sizeAttenuation
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>
      <points geometry={coarseGeo} frustumCulled={false}>
        <pointsMaterial
          ref={coarseMat}
          color="#cfe3ff"
          size={0.075}
          sizeAttenuation
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>
      <pointLight ref={flash} color="#cfe3ff" distance={12} intensity={0} />
    </group>
  );
}

function dustGeometry(d: Dust) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(d.start.slice(), 3));
  return g;
}

function moveDust(geometry: THREE.BufferGeometry, d: Dust, travel: number) {
  const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
  const arr = pos.array as Float32Array;
  for (let i = 0; i < d.speed.length; i++) {
    const k = i * 3;
    const s = d.speed[i] * travel;
    arr[k] = d.start[k] + d.dir[k] * s;
    arr[k + 1] = d.start[k + 1] + d.dir[k + 1] * s;
    arr[k + 2] = d.start[k + 2] + d.dir[k + 2] * s;
  }
  pos.needsUpdate = true;
}

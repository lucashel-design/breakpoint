"use client";

import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import * as THREE from "three";

/**
 * The landing story in 3D (ADR 014). One number drives everything:
 * `progress` (0 → 1), written by the GSAP ScrollTrigger timeline.
 *   0.00–0.22  hero: the project cube and its beam
 *   0.22–0.48  tunnel: the camera enters the cube and flies through the files
 *   0.48–0.76  fragments: the cube decouples into chunks, one turns red
 *   0.76–1.00  eye: the AI looks at the code
 */
export default function LandingScene({ progress }: { progress: RefObject<number> }) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0.4, 10], fov: 45, near: 0.1, far: 400 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
    >
      <color attach="background" args={["#03060d"]} />
      <fog attach="fog" args={["#03060d", 25, 90]} />
      <ambientLight color="#3a5a99" intensity={0.25} />
      <pointLight color="#6fb2ff" position={[4, 6, 8]} intensity={18} distance={40} />
      <Stars />
      <Story progress={progress} />
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur intensity={1} luminanceThreshold={0.22} luminanceSmoothing={0.3} radius={0.6} />
      </EffectComposer>
    </Canvas>
  );
}

// ---------------------------------------------------------------------------
// Timeline helpers
// ---------------------------------------------------------------------------

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** 0 → 1 between a and b, eased (smoothstep). */
function seg(p: number, a: number, b: number) {
  const t = clamp01((p - a) / (b - a));
  return t * t * (3 - 2 * t);
}

const BLUE = new THREE.Color("#3d8bff");
const ICE = new THREE.Color("#cfe3ff");
const RED = new THREE.Color("#ff4d4d").multiplyScalar(1.6);
const GLOWC = new THREE.Color("#6fb2ff").multiplyScalar(1.2);

const FAR_CUBE_Z = -72;

function Story({ progress }: { progress: RefObject<number> }) {
  const heroCube = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Mesh>(null);
  const tunnel = useRef<THREE.Group>(null);
  const farCube = useRef<THREE.Group>(null);
  const eye = useRef<THREE.Group>(null);
  const look = useMemo(() => new THREE.Vector3(), []);
  const camPos = useMemo(() => new THREE.Vector3(), []);
  const explode = useRef(0);

  useFrame((state) => {
    const p = progress.current ?? 0;
    const cam = state.camera;

    // --- Camera path ---------------------------------------------------------
    const enter = seg(p, 0.2, 0.48); // through the tunnel
    const settle = seg(p, 0.46, 0.56); // arrive at the far cube
    const toEye = seg(p, 0.76, 0.92);

    // Hero: cube on the right. Tunnel: fly along -z. Then frame the far cube.
    camPos.set(
      THREE.MathUtils.lerp(-1.2, 0, enter) + toEye * -1.2,
      THREE.MathUtils.lerp(0.4, 0, enter) + settle * 0.6,
      THREE.MathUtils.lerp(10, FAR_CUBE_Z + 13, enter),
    );
    look.set(
      THREE.MathUtils.lerp(1.6, 0, enter) + toEye * 1.6,
      0,
      THREE.MathUtils.lerp(0, FAR_CUBE_Z, Math.max(enter, settle)),
    );
    cam.position.copy(camPos);
    cam.lookAt(look);

    // --- Objects -------------------------------------------------------------
    if (heroCube.current) {
      heroCube.current.rotation.y = 0.7 + p * 2;
      heroCube.current.visible = enter < 0.98;
    }
    if (beam.current) {
      const m = beam.current.material as THREE.MeshBasicMaterial;
      m.opacity = 0.85 * (1 - seg(p, 0.12, 0.25));
    }
    if (tunnel.current) {
      // Fade in while the camera approaches the cube, fade out after the flight.
      const alpha = seg(p, 0.12, 0.3) * (1 - seg(p, 0.5, 0.58));
      tunnel.current.visible = alpha > 0.001;
      tunnel.current.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.Material & { opacity: number; userData: { base?: number } };
        if (!mat || !("opacity" in mat)) return;
        mat.userData.base ??= mat.opacity;
        mat.opacity = mat.userData.base * alpha;
      });
    }

    explode.current = seg(p, 0.52, 0.72) * (1 - seg(p, 0.8, 0.95) * 0.3);
    if (farCube.current) {
      farCube.current.rotation.y = 0.8 + p * 1.5;
      farCube.current.visible = p > 0.35 && p < 0.97;
      farCube.current.scale.setScalar(1 - seg(p, 0.84, 0.97));
    }
    if (eye.current) {
      const s = seg(p, 0.78, 0.94);
      eye.current.scale.setScalar(Math.max(0.0001, s));
      eye.current.visible = s > 0.001;
      eye.current.rotation.y = -0.25 + Math.sin(state.clock.elapsedTime * 0.4) * 0.05;
    }
  });

  return (
    <>
      <group ref={heroCube} position={[3, 0.1, 0]} rotation={[0.45, 0.7, 0]}>
        <CodeCube count={6} explode={null} />
        <mesh>
          <boxGeometry args={[0.4, 0.4, 0.4]} />
          <meshBasicMaterial color={ICE} toneMapped={false} />
        </mesh>
      </group>
      <mesh ref={beam} position={[3, 20, -1]}>
        <boxGeometry args={[0.06, 40, 0.06]} />
        <meshBasicMaterial color="#6fb2ff" transparent opacity={0.85} toneMapped={false} />
      </mesh>
      <group ref={tunnel}>
        <Tunnel />
      </group>
      <group ref={farCube} position={[2.2, 0.3, FAR_CUBE_Z]} rotation={[0.45, 0.8, 0.1]}>
        <CodeCube count={7} explode={explode} red />
      </group>
      <group ref={eye} position={[2.6, 0.3, FAR_CUBE_Z]}>
        <Eye />
      </group>
    </>
  );
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

type Box = { home: THREE.Vector3; out: THREE.Vector3; h: number; spin: THREE.Euler; red: boolean; glow: number };

function makeCube(n: number, seedStart: number, withRed: boolean): Box[] {
  let seed = seedStart;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out: Box[] = [];
  const gap = 0.5;
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++)
      for (let z = 0; z < n; z++) {
        const outer = x === 0 || y === 0 || z === 0 || x === n - 1 || y === n - 1 || z === n - 1;
        if (!outer && rnd() > 0.15) continue;
        const home = new THREE.Vector3((x - (n - 1) / 2) * gap, (y - (n - 1) / 2) * gap, (z - (n - 1) / 2) * gap);
        const flies = rnd() < 0.4;
        out.push({
          home,
          out: flies ? home.clone().normalize().multiplyScalar(1.5 + rnd() * 4.5) : new THREE.Vector3(),
          h: 0.3 + rnd() * 0.7,
          spin: flies ? new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3) : new THREE.Euler(),
          red: withRed && flies && rnd() < 0.05,
          glow: rnd(),
        });
      }
  return out;
}

const tmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() };

/** Writes each box's matrix for an explode factor (0 = assembled, 1 = fragments). */
function placeBoxes(mesh: THREE.InstancedMesh | null, list: Box[], explode: number, shrink: number) {
  if (!mesh) return;
  list.forEach((b, i) => {
    tmp.p.copy(b.home).addScaledVector(b.out, explode);
    tmp.e.set(b.spin.x * explode, b.spin.y * explode, b.spin.z * explode);
    tmp.q.setFromEuler(tmp.e);
    tmp.s.set(0.42 * shrink, 0.42 * b.h * shrink, 0.42 * shrink);
    tmp.m.compose(tmp.p, tmp.q, tmp.s);
    mesh.setMatrixAt(i, tmp.m);
  });
  mesh.instanceMatrix.needsUpdate = true;
}

/**
 * A project as a cube of file boxes. With `explode`, it decouples into fragments.
 * Two instanced meshes: lit hull boxes and a few self-lit ones that bloom
 * (instance colors tint the base color only, so glow needs its own material).
 */
function CodeCube({ count, explode, red = false }: { count: number; explode: RefObject<number> | null; red?: boolean }) {
  const boxes = useMemo(() => makeCube(count, count * 13 + 5, red), [count, red]);
  const hull = useMemo(() => boxes.filter((b) => !b.red && b.glow <= 0.78), [boxes]);
  const lit = useMemo(() => boxes.filter((b) => b.red || b.glow > 0.78), [boxes]);
  const hullMesh = useRef<THREE.InstancedMesh>(null);
  const litMesh = useRef<THREE.InstancedMesh>(null);
  const lastExplode = useRef(-1);

  useLayoutEffect(() => {
    const c = new THREE.Color();
    lit.forEach((b, i) => litMesh.current?.setColorAt(i, c.copy(b.red ? RED : b.glow > 0.93 ? ICE : GLOWC)));
    hull.forEach((b, i) => hullMesh.current?.setColorAt(i, c.copy(BLUE).multiplyScalar(0.45 + b.glow * 0.7)));
    for (const mesh of [hullMesh.current, litMesh.current]) if (mesh?.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [hull, lit]);

  useFrame(() => {
    const e = explode?.current ?? 0;
    if (e === lastExplode.current) return; // nothing changed: skip the GPU upload
    lastExplode.current = e;
    placeBoxes(hullMesh.current, hull, e, 1);
    placeBoxes(litMesh.current, lit, e, 0.9);
  });

  return (
    <>
      <instancedMesh ref={hullMesh} args={[undefined, undefined, hull.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" emissive="#123a8a" emissiveIntensity={0.9} metalness={0.35} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={litMesh} args={[undefined, undefined, lit.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>
    </>
  );
}

function makeTunnel(n: number) {
  let seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: n }, () => {
    const a = rnd() * Math.PI * 2;
    const r = 2.6 + rnd() * 2.6;
    const s = 0.3 + rnd() * 0.8;
    return { p: new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, -2 - rnd() * 58), s, l: 1 + rnd() * 4, glow: rnd() };
  });
}

/** Walls of file boxes and light lines the camera flies through. */
function Tunnel() {
  const boxes = useMemo(() => makeTunnel(700), []);
  const lines = useMemo(() => makeTunnel(220), []);
  const boxMesh = useRef<THREE.InstancedMesh>(null);
  const lineMesh = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    boxes.forEach((b, i) => {
      m.compose(b.p, new THREE.Quaternion(), new THREE.Vector3(b.s, b.s, b.s * b.l));
      boxMesh.current?.setMatrixAt(i, m);
      boxMesh.current?.setColorAt(i, c.copy(b.glow > 0.8 ? ICE : BLUE).multiplyScalar(0.5 + b.glow * 0.8));
    });
    lines.forEach((l, i) => {
      m.compose(l.p.clone().multiplyScalar(0.8), new THREE.Quaternion(), new THREE.Vector3(0.02, 0.02, 3 + l.l * 2));
      lineMesh.current?.setMatrixAt(i, m);
    });
    for (const mesh of [boxMesh.current, lineMesh.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [boxes, lines]);

  return (
    <>
      <instancedMesh ref={boxMesh} args={[undefined, undefined, boxes.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#0d2a66"
          emissiveIntensity={1.1}
          metalness={0.35}
          roughness={0.5}
          transparent
          depthWrite={false}
        />
      </instancedMesh>
      <instancedMesh ref={lineMesh} args={[undefined, undefined, lines.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#6fb2ff" transparent opacity={0.6} toneMapped={false} />
      </instancedMesh>
    </>
  );
}

function Eye() {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[1.9, 64, 64]} />
        <meshStandardMaterial color="#0d2b66" emissive={BLUE} emissiveIntensity={0.22} metalness={0.3} roughness={0.35} />
      </mesh>
      <mesh position-z={1.92}>
        <circleGeometry args={[1.18, 64]} />
        <meshBasicMaterial color="#04102a" />
      </mesh>
      {[0, 1, 2, 3, 4].map((k) => (
        <mesh key={k} position-z={1.94}>
          <ringGeometry args={[0.42 + k * 0.15, 0.46 + k * 0.15, 64]} />
          <meshBasicMaterial color={k === 0 ? ICE : "#6fb2ff"} transparent opacity={0.9 - k * 0.15} toneMapped={false} />
        </mesh>
      ))}
      <mesh>
        <ringGeometry args={[2.38, 2.43, 128]} />
        <meshBasicMaterial color="#6fb2ff" transparent opacity={0.6} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

function makeStars(count: number) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const positions = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(90 + rnd() * 120);
    positions.set([v.x, v.y, v.z - 40], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return g;
}

function Stars() {
  const geometry = useMemo(() => makeStars(3000), []);
  return (
    <points geometry={geometry}>
      <pointsMaterial color="#9fc4ff" size={0.4} sizeAttenuation transparent opacity={0.7} fog={false} />
    </points>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { easing } from "maath";
import * as THREE from "three";
import type { ModuleId } from "@/components/station/modules";
import { scanShot, shotFor } from "./layout";
import { useScanState } from "./stationEvents";
import { Station } from "./Station";
import { LabelProjector, StationLabels } from "./StationLabels";
import { StationContext } from "./useStationHover";

type Props = {
  active: ModuleId | null;
  /** Navigation when a 3D module (not its label) is clicked. */
  onOpen: (href: string) => void;
  reducedMotion: boolean;
};

const HREF: Record<ModuleId, string> = { scan: "/analyses/new", archive: "/archive", hangars: "/projects", core: "/core" };

/** The persistent 3D layer (ADR 009/012). Mounted once in the station layout. */
export default function StationScene({ active, onOpen, reducedMotion }: Props) {
  const [hovered, setHovered] = useState<ModuleId | null>(null);
  const [visible, setVisible] = useState(true);
  // Stable mutable registries (identity never changes; filled by refs, read per frame).
  const [anchors] = useState(() => new Map<ModuleId, THREE.Object3D>());
  const [labels] = useState(() => new Map<ModuleId, HTMLElement>());
  const registerAnchor = useCallback(
    (id: ModuleId, o: THREE.Object3D | null) => {
      if (o) anchors.set(id, o);
      else anchors.delete(id);
    },
    [anchors],
  );

  // Stop rendering while the tab is hidden: no GPU work nobody sees.
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  return (
    <StationContext.Provider value={{ hovered, setHovered, registerAnchor }}>
      <Canvas
        dpr={[1, 2]}
        frameloop={visible ? "always" : "never"}
        camera={{ position: [0, 3.2, 12.5], fov: 45, near: 0.1, far: 400 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onPointerMissed={() => setHovered(null)}
        style={{ cursor: hovered ? "pointer" : "default" }}
        onClick={() => hovered && onOpen(HREF[hovered])}
      >
        <color attach="background" args={["#03060d"]} />
        <ambientLight color="#3a5a99" intensity={0.25} />
        <pointLight color="#6fb2ff" position={[4, 6, 8]} intensity={18} distance={40} />
        <Stars />
        <Rig active={active} reducedMotion={reducedMotion}>
          <Station active={active} reducedMotion={reducedMotion} />
        </Rig>
        <LabelProjector anchors={anchors} elements={labels} />
        {/* multisampling: smooth edges with bloom on (ADR 009) */}
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur intensity={1} luminanceThreshold={0.22} luminanceSmoothing={0.3} radius={0.6} />
        </EffectComposer>
      </Canvas>
      {/* The labels are the menu: only on the overview. Inside a module the header nav takes over. */}
      {active === null && <StationLabels elements={labels} />}
    </StationContext.Provider>
  );
}

/**
 * Moves the camera and turns the station toward the shot for the current URL.
 * Damping (not a timeline): if the route changes mid-flight, it just steers
 * to the new target without jumps.
 */
function Rig({ active, reducedMotion, children }: { active: ModuleId | null; reducedMotion: boolean; children: React.ReactNode }) {
  const station = useRef<THREE.Group>(null);
  const lookAt = useRef(new THREE.Vector3(0, -0.2, 0));
  // While an analysis runs in the Scan Bay, the camera moves in on the cube (ADR 020).
  const scanning = useScanState() !== null && active === "scan";
  const shot = useMemo(() => (scanning ? scanShot() : shotFor(active)), [active, scanning]);

  useFrame((state, delta) => {
    const g = station.current;
    if (!g) return;
    const smooth = reducedMotion ? 0 : 0.9;

    if (shot.stationRotation === null) {
      if (!reducedMotion) g.rotation.y += delta * 0.04; // slow orbit on the menu
    } else {
      easing.dampAngle(g.rotation, "y", shot.stationRotation, smooth, delta);
    }
    easing.damp3(state.camera.position, shot.position, smooth, delta);
    easing.damp3(lookAt.current, shot.target, smooth, delta);
    state.camera.lookAt(lookAt.current);
  });

  return (
    <group ref={station} rotation-x={0.08}>
      {children}
    </group>
  );
}

/** Deterministic star field (same on every render). */
function makeStars(count: number) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const positions = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(60 + rnd() * 100);
    positions.set([v.x, v.y, v.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return g;
}

function Stars({ count = 2500 }: { count?: number }) {
  const geometry = useMemo(() => makeStars(count), [count]);
  return (
    <points geometry={geometry}>
      <pointsMaterial color="#9fc4ff" size={0.35} sizeAttenuation transparent opacity={0.7} />
    </points>
  );
}

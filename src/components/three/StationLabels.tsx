"use client";

import Link from "next/link";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { MODULES, type ModuleId } from "@/components/station/modules";
import { useStation } from "./useStationHover";

/**
 * The 3D menu's HUD labels: real links in the normal React tree (focusable,
 * read by screen readers, Next.js navigation). Their screen position is
 * projected from 3D anchors every frame by <LabelProjector />.
 */
export function StationLabels({ elements }: { elements: Map<ModuleId, HTMLElement> }) {
  const { hovered, setHovered } = useStation();
  return (
    <nav aria-label="Station modules" className="pointer-events-none absolute inset-0 overflow-hidden">
      <ul>
        {MODULES.map((m) => {
          const lit = hovered === m.id;
          return (
            <li
              key={m.id}
              ref={(el) => {
                if (el) elements.set(m.id, el);
                else elements.delete(m.id);
              }}
              className="absolute top-0 left-0 will-change-transform"
              style={{ transform: "translate3d(-9999px, 0, 0)" }}
            >
              <Link
                href={m.href}
                onMouseEnter={() => setHovered(m.id)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(m.id)}
                onBlur={() => setHovered(null)}
                className={`hud pointer-events-auto block -translate-x-1/2 -translate-y-1/2 border px-3 py-1.5 whitespace-nowrap backdrop-blur-sm transition-colors ${
                  lit ? "border-glow bg-blue/25 text-text" : "border-line-strong bg-panel/70 text-muted"
                }`}
              >
                {lit ? "▸ " : ""}
                {m.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const v = new THREE.Vector3();

/** Inside the canvas: moves each label to its anchor's screen position. */
export function LabelProjector({
  anchors,
  elements,
}: {
  anchors: Map<ModuleId, THREE.Object3D>;
  elements: Map<ModuleId, HTMLElement>;
}) {
  const size = useThree((s) => s.size);
  const last = useRef(new Map<ModuleId, string>());

  useFrame(({ camera }) => {
    for (const [id, anchor] of anchors) {
      const el = elements.get(id);
      if (!el) continue;
      v.setFromMatrixPosition(anchor.matrixWorld).project(camera);
      const behind = v.z > 1;
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      const transform = behind ? "translate3d(-9999px, 0, 0)" : `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      // Write to the DOM only when the value changes.
      if (last.current.get(id) !== transform) {
        el.style.transform = transform;
        last.current.set(id, transform);
      }
    }
  });
  return null;
}

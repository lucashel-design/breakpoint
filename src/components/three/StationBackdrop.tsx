"use client";

import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { moduleForPath } from "@/components/station/modules";

// three.js is only downloaded when the 3D layer is actually used (desktop).
const StationScene = dynamic(() => import("./StationScene"), { ssr: false });

const DESKTOP = "(min-width: 1024px)";
const REDUCED = "(prefers-reduced-motion: reduce)";

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Decides whether the 3D station is shown (desktop + WebGL) and keeps it
 * mounted across routes. Without it, the 2D HUD pages work exactly the same.
 */
export function StationBackdrop() {
  const router = useRouter();
  // The URL drives the camera (ADR 009). Reading it needs <Suspense> (Cache Components).
  const pathname = usePathname();
  const active = moduleForPath(pathname);
  const [enabled, setEnabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP);
    const reduced = window.matchMedia(REDUCED);
    const webgl = hasWebGL();
    const update = () => {
      setEnabled(desktop.matches && webgl);
      setReducedMotion(reduced.matches);
    };
    update();
    desktop.addEventListener("change", update);
    reduced.addEventListener("change", update);
    return () => {
      desktop.removeEventListener("change", update);
      reduced.removeEventListener("change", update);
    };
  }, []);

  // Lets CSS adapt the 2D layout when the 3D menu is on (e.g. hide duplicate cards).
  useEffect(() => {
    document.documentElement.toggleAttribute("data-station-3d", enabled);
    return () => document.documentElement.removeAttribute("data-station-3d");
  }, [enabled]);

  // A delete explosion ends with a navigation: show the HUD again on the new page.
  useEffect(() => {
    document.documentElement.removeAttribute("data-station-exploding");
  }, [pathname]);

  if (!enabled) return null;

  return (
    <div
      className={`station-backdrop fixed inset-0 z-0 transition-opacity duration-700 ${
        active === null ? "opacity-100" : "pointer-events-none opacity-45"
      }`}
    >
      <StationScene active={active} onOpen={(href) => router.push(href)} reducedMotion={reducedMotion} />
    </div>
  );
}

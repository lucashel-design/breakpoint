import { useEffect, useSyncExternalStore } from "react";
import type { ScanState } from "@/lib/analysis/scan-map";

// Tiny event bridge between the 2D UI and the 3D scene (ADR 013).
// The UI asks for an explosion and waits for it; if no 3D scene is listening
// (mobile, no WebGL, reduced motion), the promise resolves at once.

export type ExplodableModule = "archive" | "hangars";

type Listener = (module: ExplodableModule) => Promise<void>;

let listener: Listener | null = null;

/** Called by the 3D scene while it is mounted. Returns an unsubscribe function. */
export function onExplode(fn: Listener): () => void {
  listener = fn;
  return () => {
    if (listener === fn) listener = null;
  };
}

/** Plays the explosion of a module's box if the 3D scene is on; resolves when it ends. */
export function playExplosion(module: ExplodableModule): Promise<void> {
  return listener ? listener(module) : Promise.resolve();
}

// ---------------------------------------------------------------------------
// "Busy" flag (ADR 012 revision): while a module holds work that a
// navigation would lose (a prepared upload, a running analysis), clicking
// outside the panel or pressing Esc must not close it.
// ---------------------------------------------------------------------------

const BUSY_ATTRIBUTE = "data-station-busy";

/** Marks the open module as busy while `busy` is true. */
export function useStationBusy(busy: boolean): void {
  useEffect(() => {
    if (!busy) return;
    document.documentElement.setAttribute(BUSY_ATTRIBUTE, "");
    return () => document.documentElement.removeAttribute(BUSY_ATTRIBUTE);
  }, [busy]);
}

/** True when closing the open module now would lose work. */
export function isStationBusy(): boolean {
  return document.documentElement.hasAttribute(BUSY_ATTRIBUTE);
}

// ---------------------------------------------------------------------------
// Live scan (ADR 020): the analysis publishes the state of every file, the
// Scan Bay cube (3D) and the scan grid (2D) render it. Kept outside React so
// the 3D layer, mounted in the layout, hears a page it does not contain.
// ---------------------------------------------------------------------------

let currentScan: ScanState | null = null;
const scanListeners = new Set<() => void>();

export function publishScan(state: ScanState | null): void {
  currentScan = state;
  // Set during the run and the short pause on the finished cube.
  document.documentElement.toggleAttribute("data-station-scanning", state !== null);
  scanListeners.forEach((listener) => listener());
}

function subscribeScan(listener: () => void) {
  scanListeners.add(listener);
  return () => {
    scanListeners.delete(listener);
  };
}

/** The current scan, or null when no analysis is running or just finished. */
export function useScanState(): ScanState | null {
  return useSyncExternalStore(
    subscribeScan,
    () => currentScan,
    () => null,
  );
}

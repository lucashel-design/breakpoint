import { useEffect } from "react";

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

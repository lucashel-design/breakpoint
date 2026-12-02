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

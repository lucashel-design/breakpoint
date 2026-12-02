"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HudButton } from "./HudButton";
import { playExplosion, type ExplodableModule } from "@/components/three/stationEvents";

type Props = {
  /** Server Action that deletes the item and reports success. */
  action: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  id: string;
  /** What is being deleted, e.g. "this report" or "the project Portfolio". */
  what: string;
  /** Extra consequence shown in the dialog. */
  detail?: string;
  redirectTo: string;
  /** Station module whose box explodes in 3D after the deletion (ADR 013). */
  module: ExplodableModule;
};

/**
 * Confirm → server deletes → only then the UI reacts (ADR 009/010/013):
 * the module's box explodes in 3D (if the 3D layer is on), then the page
 * navigates away. If the deletion fails, nothing explodes.
 */
export function DeleteButton({ action, id, what, detail, redirectTo, module }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function confirm() {
    setError("");
    startTransition(async () => {
      const result = await action(id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      dialog.current?.close();
      // Hides the HUD while the box explodes. The station layer removes the
      // flag when the new page is shown, so the old page never flashes back.
      document.documentElement.setAttribute("data-station-exploding", "");
      await playExplosion(module);
      router.push(redirectTo);
      router.refresh();
    });
  }

  return (
    <>
      <HudButton variant="danger" onClick={() => dialog.current?.showModal()}>
        Delete
      </HudButton>
      <dialog
        ref={dialog}
        aria-labelledby={`delete-${id}`}
        className="m-auto max-w-md border border-critical/60 bg-panel p-8 text-text backdrop:bg-void/80 backdrop:backdrop-blur-sm"
      >
        <h2 id={`delete-${id}`} className="text-2xl font-light">
          Delete {what}?
        </h2>
        <p className="mt-3 text-muted">
          This cannot be undone.{detail ? ` ${detail}` : ""}
        </p>
        {error && (
          <p role="alert" className="mt-3 text-critical">
            {error}
          </p>
        )}
        <div className="mt-6 flex gap-3">
          <HudButton variant="danger" onClick={confirm} disabled={pending}>
            {pending ? "Deleting…" : "Delete"}
          </HudButton>
          <HudButton onClick={() => dialog.current?.close()} disabled={pending}>
            Cancel
          </HudButton>
        </div>
      </dialog>
    </>
  );
}

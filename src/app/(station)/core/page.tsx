import { Suspense } from "react";
import { getCurrentUser } from "@/lib/session";
import { creditsLeft } from "@/lib/analysis/repository";
import { CREDITS_PER_CHUNK, MONTHLY_CREDITS } from "@/lib/analysis/credits";
import { MODEL_PRICES } from "@/lib/pricing";
import { HudPanel } from "@/components/hud/HudPanel";
import { SignOutButton } from "@/components/SignOutButton";

export const metadata = { title: "Core · Breakpoint" };

export default function CorePage() {
  return (
    <Suspense fallback={<p className="hud text-muted">Reading core…</p>}>
      <Core />
    </Suspense>
  );
}

async function Core() {
  const user = await getCurrentUser();
  const credits = await creditsLeft(user.id);
  const used = MONTHLY_CREDITS - credits;

  return (
    <>
      <div>
        <p className="hud mb-3 text-glow">Core</p>
        <h1 className="text-5xl font-light tracking-[-0.03em]">{user.name}</h1>
      </div>
      <HudPanel aria-labelledby="credits-title">
        <h2 id="credits-title" className="hud text-muted">
          Credits this month
        </h2>
        <p className="mt-3 text-4xl font-light">
          {credits} <span className="text-muted">/ {MONTHLY_CREDITS}</span>
        </p>
        <div className="mt-4 h-1.5 bg-line" aria-hidden>
          <div className="h-full bg-glow" style={{ width: `${(credits / MONTHLY_CREDITS) * 100}%` }} />
        </div>
        <p className="mt-4 text-muted">
          {used} used. Standard analysis ({MODEL_PRICES.standard.model}) costs {CREDITS_PER_CHUNK.standard} credit
          per part; deep ({MODEL_PRICES.deep.model}) costs {CREDITS_PER_CHUNK.deep}. Credits renew on the 1st of each
          month and are not returned when you delete an analysis.
        </p>
      </HudPanel>
      <HudPanel aria-labelledby="privacy-title">
        <h2 id="privacy-title" className="hud text-muted">
          Your data
        </h2>
        <p className="mt-3 text-muted">
          Your project is prepared in your browser and secrets are masked before anything is sent. Breakpoint stores
          reports and short masked snippets, encrypted, never your full code. Deleting an analysis or a project
          removes them.
        </p>
      </HudPanel>
      <div>
        <SignOutButton />
      </div>
    </>
  );
}

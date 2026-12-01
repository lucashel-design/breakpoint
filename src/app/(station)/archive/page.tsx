import { Suspense } from "react";
import { getCurrentUser } from "@/lib/session";
import { listAnalyses } from "@/lib/analysis/repository";
import { AnalysisList } from "@/components/hud/AnalysisList";
import { HudLink } from "@/components/hud/HudButton";

export const metadata = { title: "Archive · Breakpoint" };

export default function ArchivePage() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="hud mb-3 text-glow">Archive</p>
          <h1 className="text-5xl font-light tracking-[-0.03em]">Every analysis</h1>
        </div>
        <HudLink href="/analyses/new" variant="primary">
          New analysis
        </HudLink>
      </div>
      <Suspense fallback={<p className="hud text-muted">Loading archive…</p>}>
        <History />
      </Suspense>
    </>
  );
}

async function History() {
  const user = await getCurrentUser();
  return <AnalysisList rows={await listAnalyses(user.id)} />;
}

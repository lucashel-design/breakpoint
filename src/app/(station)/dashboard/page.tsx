import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/session";
import { creditsLeft, listAnalyses, listProjects } from "@/lib/analysis/repository";
import { MONTHLY_CREDITS } from "@/lib/analysis/credits";
import { MODULES } from "@/components/station/modules";

export const metadata = { title: "Station · Breakpoint" };

// 2D station menu. On desktop the 3D station (ADR 009) will be drawn behind
// it and these cards become the accessible twin of the 3D modules.
export default function StationPage() {
  return (
    <Suspense fallback={<p className="hud text-muted">Docking…</p>}>
      <Station />
    </Suspense>
  );
}

async function Station() {
  const user = await getCurrentUser();
  const [analyses, projects, credits] = await Promise.all([
    listAnalyses(user.id),
    listProjects(user.id),
    creditsLeft(user.id),
  ]);

  const status: Record<string, string> = {
    scan: `${credits} credits available`,
    archive: `${analyses.length} ${analyses.length === 1 ? "analysis" : "analyses"}`,
    hangars: `${projects.length} ${projects.length === 1 ? "project" : "projects"}`,
    core: `${credits} / ${MONTHLY_CREDITS} credits`,
  };

  return (
    <>
      <div>
        <p className="hud mb-3 text-glow">Station · Online</p>
        <h1 className="text-5xl font-light tracking-[-0.03em]">Where to, {user.name.split(" ")[0]}?</h1>
      </div>
      <ul className="station-cards grid gap-4 sm:grid-cols-2">
        {MODULES.map((m) => (
          <li key={m.id}>
            <Link
              href={m.href}
              className="group glow-edge flex h-full flex-col gap-3 bg-panel/70 p-6 transition-colors hover:bg-blue/10"
            >
              <span className="hud text-glow">▸ {m.name}</span>
              <span className="text-lg">{m.blurb}</span>
              <span className="hud mt-auto text-muted">{status[m.id]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

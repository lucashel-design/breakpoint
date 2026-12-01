import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/session";
import { listProjects } from "@/lib/analysis/repository";

export const metadata = { title: "Hangars · Breakpoint" };

const date = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" });

export default function ProjectsPage() {
  return (
    <>
      <div>
        <p className="hud mb-3 text-glow">Hangars</p>
        <h1 className="text-5xl font-light tracking-[-0.03em]">Projects</h1>
        <p className="mt-3 max-w-xl text-muted">
          Save analyses into a project to follow it over time. Create one from the Scan Bay.
        </p>
      </div>
      <Suspense fallback={<p className="hud text-muted">Loading hangars…</p>}>
        <Projects />
      </Suspense>
    </>
  );
}

async function Projects() {
  const user = await getCurrentUser();
  const projects = await listProjects(user.id);
  if (projects.length === 0) return <p className="text-muted">No projects yet.</p>;

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {projects.map((p) => (
        <li key={p.id}>
          <Link
            href={`/projects/${p.id}`}
            className="glow-edge flex h-full flex-col gap-3 bg-panel/70 p-6 transition-colors hover:bg-blue/10"
          >
            <span className="text-2xl font-light">{p.name}</span>
            <span className="hud text-muted">
              {p.analysisCount} {p.analysisCount === 1 ? "analysis" : "analyses"}
              {p.lastAnalysisAt ? ` · last ${date.format(new Date(p.lastAnalysisAt))}` : ""}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

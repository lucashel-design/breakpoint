import { Suspense } from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/session";
import { getOwnedProject, listAnalyses } from "@/lib/analysis/repository";
import { projectTimelineCounts } from "@/lib/analysis/comparison";
import { AnalysisList } from "@/components/hud/AnalysisList";
import { DeleteButton } from "@/components/hud/DeleteButton";
import { HudLink } from "@/components/hud/HudButton";
import { deleteProjectAction } from "../../actions";

export const metadata = { title: "Project · Breakpoint" };

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <Suspense fallback={<p className="hud text-muted">Opening hangar…</p>}>
      <Project params={params} />
    </Suspense>
  );
}

async function Project({ params }: { params: PageProps<"/projects/[id]">["params"] }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await getCurrentUser();
  const project = await getOwnedProject(user.id, id);
  if (!project) notFound();
  const [rows, comparisons] = await Promise.all([
    listAnalyses(user.id, { projectId: id }),
    projectTimelineCounts(user.id, id),
  ]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="hud mb-3 text-glow">Hangars / Project</p>
          <h1 className="text-5xl font-light tracking-[-0.03em]">{project.name}</h1>
        </div>
        <div className="flex gap-3">
          <HudLink href={`/analyses/new?project=${project.id}`} variant="primary">
            Analyze again
          </HudLink>
          <DeleteButton
          module="hangars"
            action={deleteProjectAction}
            id={project.id}
            what={`the project ${project.name}`}
            detail={`Its ${rows.length} ${rows.length === 1 ? "analysis" : "analyses"} and reports are deleted too.`}
            redirectTo="/projects"
          />
        </div>
      </div>
      <section aria-labelledby="timeline" className="flex flex-col gap-4">
        <h2 id="timeline" className="hud text-muted">
          Timeline
        </h2>
        <AnalysisList rows={rows} showProject={false} comparisons={comparisons} />
      </section>
    </>
  );
}

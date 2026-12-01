import { Suspense } from "react";
import { getCurrentUser } from "@/lib/session";
import { listProjects } from "@/lib/analysis/repository";
import { UploadPanel } from "@/components/upload/UploadPanel";

export const metadata = { title: "Scan Bay · Breakpoint" };

// Server Actions on this page call the AI; give them up to the Hobby maximum.
export const maxDuration = 300;

export default function ScanBayPage({ searchParams }: PageProps<"/analyses/new">) {
  return (
    <>
      <div>
        <p className="hud mb-3 text-glow">Scan Bay</p>
        <h1 className="text-5xl font-light tracking-[-0.03em]">New analysis</h1>
      </div>
      <Suspense fallback={<p className="hud text-muted">Opening the bay…</p>}>
        <ScanBay searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ScanBay({ searchParams }: { searchParams: PageProps<"/analyses/new">["searchParams"] }) {
  const user = await getCurrentUser();
  const projects = (await listProjects(user.id)).map(({ id, name }) => ({ id, name }));
  const { project } = await searchParams;
  const preselected = typeof project === "string" && projects.some((p) => p.id === project) ? project : null;

  return (
    <UploadPanel
      projects={projects}
      initialTarget={preselected ? { kind: "existing", projectId: preselected } : { kind: "standalone" }}
    />
  );
}

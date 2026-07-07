import { Suspense } from "react";
import { getProjects } from "../../lib/api";
import { visibleProjects } from "../../lib/features";
import ProjectsShell from "../../components/ProjectsShell";

export const dynamic = "force-dynamic";

export default async function Projects() {
  const projects = visibleProjects(await getProjects());
  return (
    <Suspense fallback={<div className="projects-shell"><p className="muted" style={{ padding: 24 }}>Loading…</p></div>}>
      <ProjectsShell projects={projects} />
    </Suspense>
  );
}

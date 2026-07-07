/**
 * Feature flags. Work-in-progress projects are hidden from the public site in
 * production but visible in dev (so you can keep building them), and can be
 * force-shown in prod with `NEXT_PUBLIC_SHOW_WIP_PROJECTS=1`.
 */

/** Case studies not ready to ship — hidden in prod (index, home, palette, direct URL). */
const WIP_PROJECT_SLUGS = new Set(["notiq", "db-labs"]);

export const showWipProjects =
  process.env.NEXT_PUBLIC_SHOW_WIP_PROJECTS === "1" ||
  process.env.NODE_ENV === "development";

export function isProjectHidden(slug: string): boolean {
  return !showWipProjects && WIP_PROJECT_SLUGS.has(slug);
}

/** Drop WIP projects from a list unless they're enabled. */
export function visibleProjects<T extends { slug: string }>(projects: T[]): T[] {
  if (showWipProjects) return projects;
  return projects.filter((project) => !WIP_PROJECT_SLUGS.has(project.slug));
}

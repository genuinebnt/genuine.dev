/**
 * Feature flags.
 *
 * Project visibility is **not** one of them: a project is public exactly when its CMS
 * document is published. A second, hardcoded WIP slug list used to gate the hand-built
 * pages, and would have kept a freshly published case study hidden in production.
 */

/** Public project lists come straight from the API, which serves only published docs. */
export function visibleProjects<T extends { slug: string }>(projects: T[]): T[] {
  return projects;
}

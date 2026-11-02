/**
 * The header's crumb as a list of steps: the area, the places between it and the page
 * (a post's topic and series), and the page itself. Only the page itself is not a link.
 */

export type Crumb = { label: string; href: string };
export type CrumbStep = { label: string; href: string | null };

export function crumbSteps(area: Crumb | null, trail: Crumb[], here: string): CrumbStep[] {
  const between: CrumbStep[] = trail.filter((step) => step.label && step.href);
  return [...(area ? [area] : []), ...between, { label: here, href: null }];
}

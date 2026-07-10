/** Slugs whose case studies get the wide portfolio treatment (accent bar, WIP gating). */
export const PORTFOLIO_SLUGS = ["notiq", "genuine-dev", "db-labs"] as const;

export type PortfolioSlug = (typeof PORTFOLIO_SLUGS)[number];

export type ProjectStatus = "complete" | "wip";

const PROJECT_ACCENTS: Record<PortfolioSlug, string> = {
  notiq: "var(--acc)",
  "genuine-dev": "var(--blue)",
  "db-labs": "var(--purple)",
};

const LEGACY_REDIRECTS: Record<string, string> = {
  "genuine-folio": "/projects/genuine-dev",
};

/** Case-study href. Every project is a CMS document now. */
export function projectCaseStudyHref(slug: string): string {
  return `/projects/${slug}`;
}

/** Redirect target for legacy slugs; null when the slug is served from the CMS. */
export function portfolioRedirectPath(slug: string): string | null {
  return LEGACY_REDIRECTS[slug] ?? null;
}

export function isPortfolioPage(slug: string): slug is PortfolioSlug {
  return PORTFOLIO_SLUGS.includes(slug as PortfolioSlug);
}

/** Accent bar color for known portfolio slugs. */
export function projectAccentColor(slug: string): string | null {
  if (isPortfolioPage(slug)) return PROJECT_ACCENTS[slug];
  return null;
}

/** Explicit metadata.status only — learning projects omit status badges. */
export function projectStatusFromMetadata(
  metadata?: Record<string, unknown>,
): ProjectStatus | null {
  const raw = metadata?.status as string | undefined;
  if (!raw) return null;
  return raw.toLowerCase() === "complete" ? "complete" : "wip";
}

export function projectStatusLabel(status: ProjectStatus): string {
  return status === "complete" ? "complete" : "in progress";
}

/** Default rainbow divider colors shared by portfolio case studies. */
export const PORTFOLIO_RAINBOW = [
  "var(--warn)",
  "var(--purple)",
  "var(--blue)",
  "var(--acc)",
  "var(--faint)",
] as const;

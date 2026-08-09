/**
 * Per-page content width (persisted in localStorage, owner-controlled).
 *
 * Some pages are reading surfaces that want a measure; others *are* their width —
 * a force-directed canvas or a three-pane comparison has nothing to gain from
 * being boxed in. Rather than hard-coding that judgement, each page carries a
 * width the owner can change in Admin → Settings → Layout.
 */

export const PAGE_LAYOUT_STORAGE_KEY = "pageLayoutSettings";

/** `full` removes the cap entirely; the other two centre on a fixed measure. */
export type PageWidth = "full" | "wide" | "narrow";

export const PAGE_WIDTHS: Record<PageWidth, { label: string; description: string }> = {
  full: { label: "full bleed", description: "Edge to edge — no cap." },
  wide: { label: "wide", description: "Centred, roomy measure." },
  narrow: { label: "narrow", description: "Centred, tighter measure." },
};

/**
 * Configurable surfaces, in the order the settings page lists them. The admin
 * editor is deliberately absent: its file tree, document and inspector are a
 * single three-column instrument, and capping it would break the layout rather
 * than restyle it.
 */
export const PAGE_SURFACES = {
  home: { label: "Landing", description: "The front page", match: (p: string) => p === "/" },
  blog: {
    label: "Articles",
    description: "/blog index and posts",
    match: (p: string) => p === "/blog" || p.startsWith("/blog/"),
  },
  series: {
    label: "Series",
    description: "/series index and detail",
    match: (p: string) => p === "/series" || p.startsWith("/series/"),
  },
  projects: {
    label: "Projects",
    description: "/projects index and case studies",
    match: (p: string) => p === "/projects" || p.startsWith("/projects/"),
  },
  wiki: {
    label: "Wiki",
    description: "Books and chapters",
    match: (p: string) => p.startsWith("/wiki"),
  },
  about: {
    label: "About",
    description: "/about, /now and /uses",
    match: (p: string) => p === "/about" || p === "/now" || p === "/uses",
  },
  graph: { label: "Graph", description: "The corpus canvas", match: (p: string) => p === "/graph" },
  discover: {
    label: "Discover",
    description: "Semantic neighbours, three panes",
    match: (p: string) => p === "/discover",
  },
  admin: {
    label: "Admin",
    description: "Content lists and settings (not the editor)",
    match: (p: string) => p.startsWith("/admin"),
  },
} as const;

export type PageSurfaceId = keyof typeof PAGE_SURFACES;

export const SURFACE_ORDER: PageSurfaceId[] = [
  "home",
  "blog",
  "series",
  "projects",
  "wiki",
  "about",
  "graph",
  "discover",
  "admin",
];

/**
 * Reading surfaces default to a measure; the rest default to full bleed, either
 * because the page is a canvas (graph, discover) or because its layout is
 * already a composition that fills the viewport (about, admin). The landing page
 * is a reading surface too — it leads with prose and a card grid, both of which
 * want the same measure the article index uses.
 */
const DEFAULT_WIDTHS: Record<PageSurfaceId, PageWidth> = {
  home: "wide",
  blog: "wide",
  series: "wide",
  projects: "wide",
  wiki: "wide",
  about: "full",
  graph: "full",
  discover: "full",
  admin: "full",
};

export type PageLayoutSettings = {
  surfaces: Record<PageSurfaceId, PageWidth>;
  /** The navbar's own measure — it can centre with the content or span the viewport. */
  nav: PageWidth;
};

export function defaultPageLayout(): PageLayoutSettings {
  return { surfaces: { ...DEFAULT_WIDTHS }, nav: "full" };
}

export function readPageLayout(): PageLayoutSettings {
  const base = defaultPageLayout();
  if (typeof window === "undefined") return base;
  try {
    const raw = localStorage.getItem(PAGE_LAYOUT_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PageLayoutSettings>;
    for (const id of SURFACE_ORDER) {
      const value = parsed.surfaces?.[id];
      if (isWidth(value)) base.surfaces[id] = value;
    }
    if (isWidth(parsed.nav)) base.nav = parsed.nav;
    return base;
  } catch {
    return base;
  }
}

function isWidth(value: unknown): value is PageWidth {
  return value === "full" || value === "wide" || value === "narrow";
}

export function writePageLayout(settings: PageLayoutSettings) {
  localStorage.setItem(PAGE_LAYOUT_STORAGE_KEY, JSON.stringify(settings));
  window.dispatchEvent(new Event("page-layout-updated"));
}

/**
 * The width for a path. Ordered most-specific first so `/admin/settings` doesn't
 * fall through to a broader surface, and unmatched paths (tags, offline, 404)
 * take the narrow reading measure.
 */
export function widthForPath(settings: PageLayoutSettings, pathname: string): PageWidth {
  const match = SURFACE_ORDER.find((id) => PAGE_SURFACES[id].match(pathname));
  return match ? settings.surfaces[match] : "narrow";
}

/**
 * Admin-controlled navbar configuration (persisted in localStorage).
 *
 * Three independent axes, all editable from Admin → Settings → Navbar:
 * `layout` (how the bar looks), `sections` (which page links it carries) and
 * `widgets` (which utility controls, where, in what order).
 */

export const NAVBAR_STORAGE_KEY = "navbarSettings";

// ── section links ────────────────────────────────────────────────────────────

/**
 * The site's top-level destinations. Each takes one of the theme's own semantic
 * slots as its tint, so sections stay distinct from each other while still
 * harmonising with whatever theme is active.
 */
export const NAVBAR_SECTIONS = {
  blog: { label: "Articles", href: "/blog", tint: "var(--blue)" },
  series: { label: "Series", href: "/series", tint: "var(--purple)" },
  projects: { label: "Projects", href: "/projects", tint: "var(--green)" },
  wiki: { label: "Wiki", href: "/wiki", tint: "var(--teal)" },
  graph: { label: "Graph", href: "/graph", tint: "var(--pink)" },
  discover: { label: "Discover", href: "/discover", tint: "var(--acc)" },
  about: { label: "About", href: "/about", tint: "var(--warn)" },
} as const;

export type NavbarSectionId = keyof typeof NAVBAR_SECTIONS;

export const SECTION_ORDER: NavbarSectionId[] = [
  "blog",
  "series",
  "projects",
  "wiki",
  "graph",
  "discover",
  "about",
];

/** Extra paths that light up a section beyond its own `href` prefix. */
const SECTION_ALIASES: Partial<Record<NavbarSectionId, readonly string[]>> = {
  about: ["/now", "/uses"],
};

export type NavbarSectionConfig = {
  enabled: boolean;
  order: number;
  /** Overrides the registry label; blank falls back to the default. */
  label: string;
};

/** True when `pathname` belongs to this section (own prefix or a listed alias). */
export function isSectionActive(id: NavbarSectionId, pathname: string): boolean {
  if (pathname.startsWith(NAVBAR_SECTIONS[id].href)) return true;
  return (SECTION_ALIASES[id] ?? []).some((alias) => pathname === alias);
}

// ── widgets ──────────────────────────────────────────────────────────────────

export const NAVBAR_WIDGETS = {
  clock: {
    label: "Clock",
    description: "Live time and date (timezone in Settings)",
  },
  status: {
    label: "Status line",
    description: "Short status text from Settings",
  },
  appearance: {
    label: "Light / dark",
    description: "Quick preview toggle between light, dark and auto",
  },
  theme: {
    label: "Theme picker",
    description: "Theme families and accent colors (preview only)",
  },
  pomodoro: {
    label: "Pomodoro",
    description: "25 / 5 minute focus timer",
  },
  countdown: {
    label: "Countdown",
    description: "Custom countdown timer",
  },
  search: {
    label: "Search",
    description: "Opens the command palette (⌘K shortcut)",
  },
  notifications: {
    label: "Notifications",
    description: "Scheduled publishes and admin alerts (login required)",
  },
} as const;

export type NavbarWidgetId = keyof typeof NAVBAR_WIDGETS;

/** Which cluster a widget sits in — beside the section links, or after the gap. */
export type NavbarSide = "left" | "right";

export type NavbarWidgetConfig = {
  enabled: boolean;
  order: number;
  side: NavbarSide;
  /** Also show this widget on /admin pages (independent of the public site). */
  showInAdmin: boolean;
  /** Drop this widget on narrow screens, where bar width is scarce. */
  hideOnNarrow: boolean;
};

export const DEFAULT_ORDER: NavbarWidgetId[] = [
  "clock",
  "status",
  "appearance",
  "theme",
  "pomodoro",
  "countdown",
  "notifications",
  "search",
];

/**
 * Widgets that make sense while working in the admin panel by default. Theme picker is
 * excluded — it's a per-session preview toggle that would fight the persistent site theme
 * set in Settings → Theme, and there's no admin workflow that needs it there.
 */
const DEFAULT_SHOW_IN_ADMIN: Record<NavbarWidgetId, boolean> = {
  clock: true,
  status: false,
  appearance: true,
  theme: false,
  pomodoro: false,
  countdown: false,
  notifications: true,
  search: true,
};

/**
 * Widgets worth their width on a phone. Search and the appearance toggle earn it;
 * timers and the clock are desk companions and read as clutter at 400px.
 */
const DEFAULT_HIDE_ON_NARROW: Record<NavbarWidgetId, boolean> = {
  clock: true,
  status: true,
  appearance: false,
  theme: true,
  pomodoro: true,
  countdown: true,
  notifications: false,
  search: false,
};

// ── layout ───────────────────────────────────────────────────────────────────

/** How much chrome a section link carries at rest. */
export type NavbarLinkStyle = "ghost" | "outline" | "boxed";
/** Height of every control in the bar. */
export type NavbarDensity = "compact" | "default" | "roomy";
/** Corner radius shared by every control in the bar. */
export type NavbarCorner = "square" | "soft" | "round";
/** How the admin entry point appears once you're logged in. */
export type NavbarAdminEntry = "button" | "link" | "hidden";

export type NavbarLayout = {
  linkStyle: NavbarLinkStyle;
  density: NavbarDensity;
  corner: NavbarCorner;
  /** Hairline rules between widget groups on the right. */
  dividers: boolean;
  /** Auto-hide the bar when scrolling down on narrow screens. */
  hideOnScroll: boolean;
  adminEntry: NavbarAdminEntry;
};

export const DEFAULT_LAYOUT: NavbarLayout = {
  linkStyle: "ghost",
  density: "default",
  corner: "soft",
  dividers: true,
  hideOnScroll: true,
  adminEntry: "button",
};

/** Control height per density, in px — consumed as `--nav-ctl-h`. */
export const DENSITY_HEIGHT: Record<NavbarDensity, string> = {
  compact: "23px",
  default: "26px",
  roomy: "30px",
};

/** Control radius per corner, consumed as `--nav-ctl-r`. */
export const CORNER_RADIUS: Record<NavbarCorner, string> = {
  square: "3px",
  soft: "5px",
  round: "100px",
};

// ── settings ─────────────────────────────────────────────────────────────────

export type NavbarSettings = {
  layout: NavbarLayout;
  sections: Record<NavbarSectionId, NavbarSectionConfig>;
  widgets: Record<NavbarWidgetId, NavbarWidgetConfig>;
};

export function defaultNavbarSettings(): NavbarSettings {
  const sections = {} as Record<NavbarSectionId, NavbarSectionConfig>;
  SECTION_ORDER.forEach((id, order) => {
    sections[id] = { enabled: true, order, label: "" };
  });

  const widgets = {} as Record<NavbarWidgetId, NavbarWidgetConfig>;
  DEFAULT_ORDER.forEach((id, order) => {
    widgets[id] = {
      enabled: true,
      order,
      side: "right",
      showInAdmin: DEFAULT_SHOW_IN_ADMIN[id],
      hideOnNarrow: DEFAULT_HIDE_ON_NARROW[id],
    };
  });

  return { layout: { ...DEFAULT_LAYOUT }, sections, widgets };
}

/** Narrows an untrusted value to one of `allowed`, falling back to `fallback`. */
function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/**
 * Reads stored settings, filling every missing field from the defaults. Settings
 * written before a field existed (or by an older layout, e.g. the collapsible
 * tray's `showCollapsed`) load without complaint — unknown keys are ignored and
 * absent ones take their default.
 */
export function readNavbarSettings(): NavbarSettings {
  const base = defaultNavbarSettings();
  if (typeof window === "undefined") return base;

  try {
    const raw = localStorage.getItem(NAVBAR_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<NavbarSettings>;

    const layout = parsed.layout;
    if (layout) {
      base.layout = {
        linkStyle: oneOf(layout.linkStyle, ["ghost", "outline", "boxed"], base.layout.linkStyle),
        density: oneOf(layout.density, ["compact", "default", "roomy"], base.layout.density),
        corner: oneOf(layout.corner, ["square", "soft", "round"], base.layout.corner),
        dividers: layout.dividers ?? base.layout.dividers,
        hideOnScroll: layout.hideOnScroll ?? base.layout.hideOnScroll,
        adminEntry: oneOf(layout.adminEntry, ["button", "link", "hidden"], base.layout.adminEntry),
      };
    }

    for (const id of SECTION_ORDER) {
      const row = parsed.sections?.[id];
      if (!row) continue;
      base.sections[id] = {
        enabled: row.enabled ?? true,
        order: typeof row.order === "number" ? row.order : base.sections[id].order,
        label: typeof row.label === "string" ? row.label : "",
      };
    }

    for (const id of DEFAULT_ORDER) {
      const row = parsed.widgets?.[id];
      if (!row) continue;
      base.widgets[id] = {
        enabled: Boolean(row.enabled),
        order: typeof row.order === "number" ? row.order : base.widgets[id].order,
        side: oneOf(row.side, ["left", "right"], base.widgets[id].side),
        showInAdmin: row.showInAdmin ?? base.widgets[id].showInAdmin,
        hideOnNarrow: row.hideOnNarrow ?? base.widgets[id].hideOnNarrow,
      };
    }

    return base;
  } catch {
    return defaultNavbarSettings();
  }
}

export function writeNavbarSettings(settings: NavbarSettings) {
  localStorage.setItem(NAVBAR_STORAGE_KEY, JSON.stringify(settings));
  window.dispatchEvent(new Event("navbar-config-updated"));
}

// ── selectors ────────────────────────────────────────────────────────────────

/** Enabled sections in display order, with the owner's label override applied. */
export function visibleSections(
  settings: NavbarSettings,
): { id: NavbarSectionId; label: string; href: string; tint: string }[] {
  return SECTION_ORDER.filter((id) => settings.sections[id].enabled)
    .sort((a, b) => settings.sections[a].order - settings.sections[b].order)
    .map((id) => ({
      id,
      label: settings.sections[id].label.trim() || NAVBAR_SECTIONS[id].label,
      href: NAVBAR_SECTIONS[id].href,
      tint: NAVBAR_SECTIONS[id].tint,
    }));
}

/** Enabled widgets for one cluster, in display order. */
export function widgetsForSide(
  settings: NavbarSettings,
  side: NavbarSide,
  opts: { admin?: boolean } = {},
): NavbarWidgetId[] {
  return DEFAULT_ORDER.filter((id) => {
    const row = settings.widgets[id];
    if (!row?.enabled || row.side !== side) return false;
    return !(opts.admin && !row.showInAdmin);
  }).sort((a, b) => settings.widgets[a].order - settings.widgets[b].order);
}

/** CSS custom properties the layout options drive, for the nav's inline style. */
export function layoutStyle(layout: NavbarLayout): Record<string, string> {
  return {
    "--nav-ctl-h": DENSITY_HEIGHT[layout.density],
    "--nav-ctl-r": CORNER_RADIUS[layout.corner],
  };
}

export function openSiteSearch() {
  window.dispatchEvent(new CustomEvent("open-cmdk"));
}

export function formatTimer(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

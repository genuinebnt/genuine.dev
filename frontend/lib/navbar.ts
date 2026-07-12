/** Admin-controlled navbar widget registry (persisted in localStorage). */

export const NAVBAR_STORAGE_KEY = "navbarSettings";

export const NAVBAR_WIDGETS = {
  clock: {
    label: "Clock",
    description: "Live time and date (timezone in Settings)",
    tray: true,
  },
  status: {
    label: "Status line",
    description: "Short status text from Settings",
    tray: true,
  },
  appearance: {
    label: "Light / dark",
    description: "Quick preview toggle between light and dark",
    tray: true,
  },
  theme: {
    label: "Theme preview",
    description: "Preset swatches and accent colors (preview only)",
    tray: true,
  },
  pomodoro: {
    label: "Pomodoro",
    description: "25 / 5 minute focus timer",
    tray: true,
  },
  countdown: {
    label: "Countdown",
    description: "Custom countdown timer",
    tray: true,
  },
  search: {
    label: "Search",
    description: "⌕ opens command palette (⌘K shortcut)",
    tray: false,
  },
  notifications: {
    label: "Notifications",
    description: "Scheduled publishes and admin alerts (login required)",
    tray: false,
  },
} as const;

export type NavbarWidgetId = keyof typeof NAVBAR_WIDGETS;

export type NavbarWidgetConfig = {
  enabled: boolean;
  order: number;
  /** Show compact control in the collapsed nav rail (default on when enabled). */
  showCollapsed: boolean;
  /** Also show this widget on /admin pages (independent of the public site). */
  showInAdmin: boolean;
};

export type NavbarSettings = {
  widgets: Record<NavbarWidgetId, NavbarWidgetConfig>;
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
 * Widgets that make sense while working in the admin panel by default. Theme preview is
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

export function defaultNavbarSettings(): NavbarSettings {
  const widgets = {} as Record<NavbarWidgetId, NavbarWidgetConfig>;
  DEFAULT_ORDER.forEach((id, order) => {
    widgets[id] = { enabled: true, order, showCollapsed: true, showInAdmin: DEFAULT_SHOW_IN_ADMIN[id] };
  });
  return { widgets };
}

export function readNavbarSettings(): NavbarSettings {
  if (typeof window === "undefined") return defaultNavbarSettings();
  try {
    const raw = localStorage.getItem(NAVBAR_STORAGE_KEY);
    if (!raw) return defaultNavbarSettings();
    const parsed = JSON.parse(raw) as Partial<NavbarSettings>;
    const base = defaultNavbarSettings();
    for (const id of DEFAULT_ORDER) {
      const row = parsed.widgets?.[id];
      if (row) {
        base.widgets[id] = {
          enabled: Boolean(row.enabled),
          order: typeof row.order === "number" ? row.order : base.widgets[id].order,
          showCollapsed: row.showCollapsed !== false,
          showInAdmin: row.showInAdmin ?? base.widgets[id].showInAdmin,
        };
      }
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

export function trayWidgetIds(settings: NavbarSettings, opts: { admin?: boolean } = {}): NavbarWidgetId[] {
  return DEFAULT_ORDER.filter((id) => {
    const row = settings.widgets[id];
    if (!NAVBAR_WIDGETS[id].tray || !row?.enabled) return false;
    if (opts.admin && !row.showInAdmin) return false;
    return true;
  }).sort((a, b) => settings.widgets[a].order - settings.widgets[b].order);
}

export function collapsedWidgetIds(settings: NavbarSettings, opts: { admin?: boolean } = {}): NavbarWidgetId[] {
  return DEFAULT_ORDER.filter((id) => {
    const row = settings.widgets[id];
    if (!row?.enabled || row.showCollapsed === false) return false;
    if (opts.admin && !row.showInAdmin) return false;
    return NAVBAR_WIDGETS[id].tray || id === "search" || id === "notifications";
  }).sort((a, b) => settings.widgets[a].order - settings.widgets[b].order);
}

export function openSiteSearch() {
  window.dispatchEvent(new CustomEvent("open-cmdk"));
}

export function formatTimer(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

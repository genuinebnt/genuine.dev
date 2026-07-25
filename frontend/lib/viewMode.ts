/** List/grid view preference for the /blog, /series, and /projects indexes.
 *  Persisted per section (a reader might want grid for projects but list for
 *  a long article index) — same localStorage/read-merge-write/dispatch-event
 *  pattern as `siteExtras.ts`'s other client-only preferences. */

export const VIEW_MODE_KEY = "viewModePrefs";

export type ViewModeSection = "blog" | "series" | "series-detail" | "projects" | "admin" | "wiki";
export type ViewMode = "list" | "grid";

type ViewModePrefs = Partial<Record<ViewModeSection, ViewMode>>;

function readViewModePrefs(): ViewModePrefs {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(VIEW_MODE_KEY);
    return raw ? (JSON.parse(raw) as ViewModePrefs) : {};
  } catch {
    return {};
  }
}

/** Defaults to "grid" for a visitor with no stored preference yet — except
 *  "admin", which defaults to "list" since bulk select/actions are list-only. */
export function readViewMode(section: ViewModeSection): ViewMode {
  return readViewModePrefs()[section] ?? (section === "admin" ? "list" : "grid");
}

export function writeViewMode(section: ViewModeSection, mode: ViewMode) {
  const next = { ...readViewModePrefs(), [section]: mode };
  localStorage.setItem(VIEW_MODE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("view-mode-updated"));
}

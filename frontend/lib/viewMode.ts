/** List/grid view preference for Home's latest posts and the /writing index, keyed by section so
 *  another index can get its own entry — same localStorage/read-merge-write/dispatch-event
 *  pattern as `siteExtras.ts`'s other client-only preferences. */

export const VIEW_MODE_KEY = "viewModePrefs";

export type ViewModeSection = "home" | "blog";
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

/** The reader's pick, else `fallback` (the owner's default, "grid" unless a page says otherwise). */
export function readViewMode(section: ViewModeSection, fallback: ViewMode = "grid"): ViewMode {
  return readViewModePrefs()[section] ?? fallback;
}

export function writeViewMode(section: ViewModeSection, mode: ViewMode) {
  const next = { ...readViewModePrefs(), [section]: mode };
  localStorage.setItem(VIEW_MODE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("view-mode-updated"));
}

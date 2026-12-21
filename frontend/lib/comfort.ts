/**
 * The reader's comfort settings in the Appearance popover: page size, high contrast, the readable font and slow motion. Kept in
 * this browser and applied as attributes on <html> (the stylesheet in `_comfort.scss` reads
 * them). Ported from anneal's `uiprefs`; the boot script mirrors `applyComfort` before first paint.
 */
export const COMFORT_PREFS_KEY = "comfortPrefs";

export const ZOOM_STEPS = ["100", "110", "125"] as const;
export type Zoom = (typeof ZOOM_STEPS)[number];

export type ComfortPrefs = { zoom: Zoom; highContrast: boolean; readableFont: boolean; slowMotion: boolean };

export const DEFAULT_COMFORT: ComfortPrefs = { zoom: "100", highContrast: false, readableFont: false, slowMotion: false };

export function parseComfortPrefs(raw: string | null): ComfortPrefs {
  let stored: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object") stored = parsed as Record<string, unknown>;
  } catch {
    // An unreadable value is the same as none.
  }
  return {
    zoom: ZOOM_STEPS.find((step) => step === stored.zoom) ?? DEFAULT_COMFORT.zoom,
    highContrast: stored.highContrast === true,
    readableFont: stored.readableFont === true,
    slowMotion: stored.slowMotion === true,
  };
}

export function readComfortPrefs(): ComfortPrefs {
  if (typeof window === "undefined") return DEFAULT_COMFORT;
  try {
    return parseComfortPrefs(localStorage.getItem(COMFORT_PREFS_KEY));
  } catch {
    return DEFAULT_COMFORT;
  }
}

export function applyComfort(prefs: ComfortPrefs) {
  const root = document.documentElement;
  if (prefs.zoom === "100") delete root.dataset.zoom;
  else root.dataset.zoom = prefs.zoom;
  if (prefs.highContrast) root.dataset.contrast = "high";
  else delete root.dataset.contrast;
  if (prefs.readableFont) root.dataset.readable = "on";
  else delete root.dataset.readable;
  if (prefs.slowMotion) root.dataset.slowMotion = "x5";
  else delete root.dataset.slowMotion;
}

export function writeComfortPrefs(change: Partial<ComfortPrefs>) {
  const next = { ...readComfortPrefs(), ...change };
  try {
    localStorage.setItem(COMFORT_PREFS_KEY, JSON.stringify(next));
  } catch {
    // Storage refused: the change still applies to this page.
  }
  applyComfort(next);
}

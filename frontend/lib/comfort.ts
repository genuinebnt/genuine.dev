/**
 * The reader's comfort settings in the Appearance popover: page size, high contrast, the readable font, slow motion and how
 * tight lists are (one choice for readers, one for the admin pages; board 29 M291). Kept in
 * this browser and applied as attributes on <html> (the stylesheet in `_comfort.scss` reads
 * them). Ported from anneal's `uiprefs`; the boot script mirrors `applyComfort` before first paint.
 */
export const COMFORT_PREFS_KEY = "comfortPrefs";

export const ZOOM_STEPS = ["100", "110", "125"] as const;
export type Zoom = (typeof ZOOM_STEPS)[number];

export const DENSITIES = ["comfortable", "compact"] as const;
export type Density = (typeof DENSITIES)[number];

export type ComfortPrefs = {
  zoom: Zoom;
  highContrast: boolean;
  readableFont: boolean;
  slowMotion: boolean;
  /** Row height of the lists readers see. */
  density: Density;
  /** Row height of the lists in the admin pages. */
  adminDensity: Density;
};

export const DEFAULT_COMFORT: ComfortPrefs = {
  zoom: "100",
  highContrast: false,
  readableFont: false,
  slowMotion: false,
  density: "comfortable",
  adminDensity: "comfortable",
};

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
    density: DENSITIES.find((value) => value === stored.density) ?? DEFAULT_COMFORT.density,
    adminDensity: DENSITIES.find((value) => value === stored.adminDensity) ?? DEFAULT_COMFORT.adminDensity,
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
  if (prefs.density === "compact") root.dataset.density = "compact";
  else delete root.dataset.density;
  if (prefs.adminDensity === "compact") root.dataset.adminDensity = "compact";
  else delete root.dataset.adminDensity;
}

export function writeComfortPrefs(change: Partial<ComfortPrefs>) {
  const next = { ...readComfortPrefs(), ...change };
  try {
    localStorage.setItem(COMFORT_PREFS_KEY, JSON.stringify(next));
  } catch {
    // Storage refused: the change still applies to this page.
  }
  applyComfort(next);
  window.dispatchEvent(new Event(COMFORT_CHANGED));
}

/** Fired on `window` after `writeComfortPrefs`, so a page showing a choice can follow it. */
export const COMFORT_CHANGED = "comfortchange";

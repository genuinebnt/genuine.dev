export const DOCK_MIN_PX = 280;
export const DOCK_MAX_PX = 560;
export const DOCK_DEFAULT_PX = 340;
const STORAGE_KEY = "genuine:assistant.dock.width";

/** Keeps a dragged or remembered width inside what the column can hold; anything that is not a number starts over at the default. */
export function clampDockWidth(width: number): number {
  if (!Number.isFinite(width)) return DOCK_DEFAULT_PX;
  return Math.round(Math.min(DOCK_MAX_PX, Math.max(DOCK_MIN_PX, width)));
}

export function savedDockWidth(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === null ? DOCK_DEFAULT_PX : clampDockWidth(Number(raw));
  } catch {
    return DOCK_DEFAULT_PX;
  }
}

export function saveDockWidth(width: number) {
  try {
    localStorage.setItem(STORAGE_KEY, String(width));
  } catch {
    // Private mode: the width holds for this visit only.
  }
}

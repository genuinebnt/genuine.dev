// Where the reading pill sits. Only the two bottom corners are offered: each is the strip under a rail that the
// rails already leave free, so the pill can't cover the article or a rail. Remembered per browser.

export type DockSide = "left" | "right";

const STORAGE_KEY = "genuine:companion.dock";

export const DEFAULT_SIDE: DockSide = "left";

/** The corner nearest to a pointer released at `clientX`. */
export function nearestSide(clientX: number, viewportWidth: number): DockSide {
  return clientX < viewportWidth / 2 ? "left" : "right";
}

/** A drag only starts after the pointer travels this far, so a click is still a click. */
export const DRAG_THRESHOLD_PX = 6;

export function dragStarted(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX;
}

/** The corner a left/right arrow key moves to, or null for any other key. */
export function sideForKey(key: string): DockSide | null {
  if (key === "ArrowLeft") return "left";
  if (key === "ArrowRight") return "right";
  return null;
}

export function parseSide(raw: string | null): DockSide {
  return raw === "right" ? "right" : DEFAULT_SIDE;
}

export function readSide(): DockSide {
  try {
    return parseSide(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_SIDE;
  }
}

export function writeSide(side: DockSide) {
  try {
    localStorage.setItem(STORAGE_KEY, side);
  } catch {
    // Private mode or blocked storage: the pill still moves, it just forgets.
  }
}

/** The docked panel's width on a desktop, from the board ("Assistant without a floating window", docs/redesign/Refresh16). A floating panel is as wide. */
export const DOCK_WIDTH_PX = 380;

/** Where the floating panel sits and how big it is, in CSS pixels from the window's top-left corner. */
export type FloatBox = { x: number; y: number; w: number; h: number };
export type Viewport = { width: number; height: number };

/** How close to the right edge the pointer must be, on letting go, for the panel to dock instead of float. */
export const SNAP_ZONE_PX = 72;
/** A floating panel keeps this much of itself on screen, so its header can always be grabbed again. */
const KEEP_VISIBLE_PX = 120;
const MIN_HEIGHT_PX = 320;
const MARGIN_PX = 24;

/** The first place a panel floats to: beside the right edge, under the header, where the docked panel just was. */
export function defaultFloat(viewport: Viewport, navHeight: number): FloatBox {
  const h = Math.max(MIN_HEIGHT_PX, Math.min(640, viewport.height - navHeight - MARGIN_PX * 2));
  return { x: Math.max(0, viewport.width - DOCK_WIDTH_PX - MARGIN_PX), y: navHeight + MARGIN_PX, w: DOCK_WIDTH_PX, h };
}

/** Pulls a box back into the window: under the header, never off the bottom, never so far aside that the header cannot be grabbed. */
export function clampFloat(box: FloatBox, viewport: Viewport, navHeight: number): FloatBox {
  const w = Math.min(box.w, Math.max(240, viewport.width));
  const h = Math.max(MIN_HEIGHT_PX, Math.min(box.h, viewport.height - navHeight));
  const x = Math.min(Math.max(box.x, KEEP_VISIBLE_PX - w), viewport.width - KEEP_VISIBLE_PX);
  const y = Math.min(Math.max(box.y, navHeight), viewport.height - 48);
  return { x, y, w, h };
}

/** Whether letting go with the pointer at `pointerX` docks the panel on the right. */
export function snapsToDock(pointerX: number, viewport: Viewport): boolean {
  return pointerX >= viewport.width - SNAP_ZONE_PX;
}

/** What storage held, or null when it is not a usable box (hand-edited, from an older build, or cut off). */
export function parseFloatBox(raw: string | null): FloatBox | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { x, y, w, h } = value as Record<string, unknown>;
    const numbers = [x, y, w, h];
    if (!numbers.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
    return { x: x as number, y: y as number, w: w as number, h: h as number };
  } catch {
    return null;
  }
}

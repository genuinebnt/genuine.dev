// Geometry for anything that floats and can be dragged: where it sits, how a position is remembered as a share of the free range so a
// different window size never loses it, and where attached bars and panels open. The reading Companion (this file's first user) and
// the assistant panel both use it. Storage here is the Companion's; the assistant keeps its own state (`lib/floating/panel.ts`).

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
/** `top` is the first row the pill may use, below the fixed header. */
export type Viewport = { width: number; height: number; top: number };
/** 0 is the left (or top) limit, 1 the right (or bottom) one. */
export type Place = { fx: number; fy: number };

const STORAGE_KEY = "genuine:companion.place";

/** Sent on `window` when a bar marked `data-float-clear` appears or goes, so a floating pill moves clear of it. */
export const FLOAT_CLEAR_CHANGED = "float-clear-changed";

/** The space kept clear between the pill (or what it opens) and the viewport's edge. */
export const EDGE_PX = 8;
const BAR_GAP_PX = 8;
const PANEL_GAP_PX = 12;
/** A drag only starts after the pointer travels this far, so a click is still a click. */
export const DRAG_THRESHOLD_PX = 6;
/** What an arrow key moves the pill by, and what it moves by with Shift held. */
export const NUDGE_PX = 16;
export const NUDGE_BIG_PX = 64;

export function dragStarted(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX;
}

function limits(size: Size, vp: Viewport) {
  const minX = EDGE_PX;
  const minY = vp.top + EDGE_PX;
  // A viewport smaller than the pill pins it to the top left rather than producing a negative range.
  return { minX, minY, maxX: Math.max(minX, vp.width - size.width - EDGE_PX), maxY: Math.max(minY, vp.height - size.height - EDGE_PX) };
}

/** The nearest point where the pill (top left corner) is wholly inside the viewport. */
export function clampPoint(point: Point, size: Size, vp: Viewport): Point {
  const { minX, minY, maxX, maxY } = limits(size, vp);
  return { x: Math.min(maxX, Math.max(minX, point.x)), y: Math.min(maxY, Math.max(minY, point.y)) };
}

export function pointFromPlace(place: Place, size: Size, vp: Viewport): Point {
  const { minX, minY, maxX, maxY } = limits(size, vp);
  return { x: minX + place.fx * (maxX - minX), y: minY + place.fy * (maxY - minY) };
}

export function placeFromPoint(point: Point, size: Size, vp: Viewport): Place {
  const { minX, minY, maxX, maxY } = limits(size, vp);
  const share = (value: number, low: number, high: number) => (high === low ? 0 : Math.min(1, Math.max(0, (value - low) / (high - low))));
  return { fx: share(point.x, minX, maxX), fy: share(point.y, minY, maxY) };
}

/** How far an arrow key moves the pill, or null for any other key. */
export function nudgeForKey(key: string, big: boolean): Point | null {
  const step = big ? NUDGE_BIG_PX : NUDGE_PX;
  switch (key) {
    case "ArrowLeft":
      return { x: -step, y: 0 };
    case "ArrowRight":
      return { x: step, y: 0 };
    case "ArrowUp":
      return { x: 0, y: -step };
    case "ArrowDown":
      return { x: 0, y: step };
    default:
      return null;
  }
}

export function parsePlace(raw: string | null): Place | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const { fx, fy } = value as Record<string, unknown>;
    const inRange = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;
    return inRange(fx) && inRange(fy) ? { fx, fy } : null;
  } catch {
    return null;
  }
}

export function readPlace(): Place | null {
  try {
    return parsePlace(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/** `null` forgets the position, so the pill returns to its default corner. */
export function writePlace(place: Place | null) {
  try {
    if (place) localStorage.setItem(STORAGE_KEY, JSON.stringify(place));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode or blocked storage: the pill still moves, it just forgets.
  }
}

export type Arrangement = {
  /** The bar's top left corner relative to the pill's, in pixels. */
  bar: Point;
  /** The panel opens above or below the pill (and the bar, when the bar is stacked with it). */
  panel: { left: number; vertical: "above" | "below"; offset: number; maxHeight: number } | null;
  barOrigin: "left" | "right" | "top" | "bottom";
};

/**
 * Decides where the bar and the panel open so that neither leaves the viewport. The bar sits beside the pill, on
 * the side with room; where neither side has room (a phone, the pill mid-screen) it stacks above or below instead.
 * The panel goes above or below, whichever has the room, and slides sideways as far as it must to stay in view;
 * when neither side has room for all of it, it takes the larger side and scrolls.
 */
export function arrange(fab: Point & Size, bar: Size, panel: Size | null, vp: Viewport): Arrangement {
  const spaceAbove = fab.y - vp.top - EDGE_PX;
  const spaceBelow = vp.height - (fab.y + fab.height) - EDGE_PX;
  const roomEnd = vp.width - EDGE_PX - (fab.x + fab.width + BAR_GAP_PX);
  const roomStart = fab.x - BAR_GAP_PX - EDGE_PX;
  const besideEnd = roomEnd >= bar.width;
  const besideStart = !besideEnd && roomStart >= bar.width;
  const stacked = !besideEnd && !besideStart;

  const wanted = (stacked ? bar.height + BAR_GAP_PX : 0) + PANEL_GAP_PX + Math.min(panel?.height ?? 0, 420);
  const above = spaceAbove >= wanted || (spaceBelow < wanted && spaceAbove >= spaceBelow);
  const vertical = above ? "above" : "below";

  let barPoint: Point;
  let barOrigin: Arrangement["barOrigin"];
  if (besideEnd) {
    barPoint = { x: fab.width + BAR_GAP_PX, y: (fab.height - bar.height) / 2 };
    barOrigin = "left";
  } else if (besideStart) {
    barPoint = { x: -(BAR_GAP_PX + bar.width), y: (fab.height - bar.height) / 2 };
    barOrigin = "right";
  } else {
    const absoluteLeft = Math.min(Math.max(EDGE_PX, fab.x + fab.width / 2 - bar.width / 2), Math.max(EDGE_PX, vp.width - EDGE_PX - bar.width));
    barPoint = { x: absoluteLeft - fab.x, y: above ? -(BAR_GAP_PX + bar.height) : fab.height + BAR_GAP_PX };
    barOrigin = above ? "bottom" : "top";
  }
  if (!panel) return { bar: barPoint, panel: null, barOrigin };

  const stack = stacked ? bar.height + BAR_GAP_PX : 0;
  const space = (above ? spaceAbove : spaceBelow) - stack - PANEL_GAP_PX;
  // Line the panel's edge up with the pill's nearer-to-centre edge, then pull it back inside the viewport.
  const alignRight = fab.x + fab.width / 2 > vp.width / 2;
  const preferred = alignRight ? fab.x + fab.width - panel.width : fab.x;
  const left = Math.min(Math.max(EDGE_PX, preferred), Math.max(EDGE_PX, vp.width - EDGE_PX - panel.width));
  return { bar: barPoint, panel: { left: left - fab.x, vertical, offset: stack + PANEL_GAP_PX, maxHeight: Math.max(120, space) }, barOrigin };
}

// Geometry for a floating pane the owner can move, resize, expand and put into a ready-made layout. Pure: the pane component and the
// stores call it, so the rules (what stays on screen, how small it may get, where each layout sits) can be tested without a browser.

/** Where a floating pane sits and how big it is, in CSS pixels from the window's top-left corner. */
export type FloatBox = { x: number; y: number; w: number; h: number };
export type Viewport = { width: number; height: number };

/** The smallest a pane may be dragged to: below this the composer and a message no longer fit side by side with the header. */
export const MIN_WIDTH_PX = 300;
export const MIN_HEIGHT_PX = 280;
/** How close to the right edge the pointer must be, on letting go, for a pane that can dock to dock instead of float. */
export const SNAP_ZONE_PX = 72;
/** A pane keeps this much of itself on screen, so its header can always be grabbed again. */
const KEEP_VISIBLE_PX = 120;
const MARGIN_PX = 24;

const between = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

/** Pulls a box back into the window: under the header, never off the bottom, never so far aside that the header cannot be grabbed. */
export function clampFloat(box: FloatBox, viewport: Viewport, navHeight: number): FloatBox {
  const w = between(box.w, MIN_WIDTH_PX, viewport.width);
  const h = between(box.h, MIN_HEIGHT_PX, viewport.height - navHeight);
  const x = Math.min(Math.max(box.x, KEEP_VISIBLE_PX - w), viewport.width - KEEP_VISIBLE_PX);
  const y = Math.min(Math.max(box.y, navHeight), viewport.height - 48);
  return { x, y, w, h };
}

/** Whether letting go with the pointer at `pointerX` docks a pane on the right. */
export function snapsToDock(pointerX: number, viewport: Viewport): boolean {
  return pointerX >= viewport.width - SNAP_ZONE_PX;
}

/** The side or corner of a pane a resize handle holds. */
export type Edge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
export const EDGES: readonly Edge[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

/**
 * The box after dragging `edge` by (`dx`, `dy`) from where the drag began. The side opposite the handle stays where it is, the box
 * stops at the window's edges and under the header, and it never gets smaller than the minimum (it stops, it does not slide).
 */
export function resizeBox(start: FloatBox, edge: Edge, dx: number, dy: number, viewport: Viewport, navHeight: number): FloatBox {
  let { x, y, w, h } = start;
  if (edge.includes("e")) w = start.w + dx;
  if (edge.includes("s")) h = start.h + dy;
  if (edge.includes("w")) {
    w = start.w - dx;
    x = start.x + dx;
  }
  if (edge.includes("n")) {
    h = start.h - dy;
    y = start.y + dy;
  }
  if (edge.includes("w") && x < 0) {
    w += x;
    x = 0;
  }
  if (edge.includes("n") && y < navHeight) {
    h += y - navHeight;
    y = navHeight;
  }
  if (edge.includes("e")) w = Math.min(w, viewport.width - x);
  if (edge.includes("s")) h = Math.min(h, viewport.height - y);
  if (w < MIN_WIDTH_PX) {
    if (edge.includes("w")) x = start.x + start.w - MIN_WIDTH_PX;
    w = MIN_WIDTH_PX;
  }
  if (h < MIN_HEIGHT_PX) {
    if (edge.includes("n")) y = start.y + start.h - MIN_HEIGHT_PX;
    h = MIN_HEIGHT_PX;
  }
  return { x, y, w, h };
}

/** A ready-made arrangement: a name, a line saying what it is for, and where it puts a pane in a given window. */
export type FloatLayout = { id: string; label: string; hint: string; place: (viewport: Viewport, navHeight: number) => FloatBox; /** Whether this arrangement has room for a history panel beside the chat. */ roomForHistory: boolean };

const centred = (width: number, height: number, viewport: Viewport, navHeight: number): FloatBox => {
  const w = Math.min(width, viewport.width - MARGIN_PX * 2);
  const h = Math.min(height, viewport.height - navHeight - MARGIN_PX * 2);
  return { x: Math.round((viewport.width - w) / 2), y: Math.round(navHeight + (viewport.height - navHeight - h) / 2), w, h };
};

/** The layouts every floating pane offers (docs/AGENT-PLAN.md §52). Docking beside the page is the assistant's own extra. */
export const LAYOUTS: readonly FloatLayout[] = [
  {
    id: "corner",
    label: "Corner",
    hint: "Small, bottom right, out of the way",
    place: (viewport, navHeight) => {
      const w = 380;
      const h = Math.min(560, viewport.height - navHeight - MARGIN_PX * 2);
      return { x: viewport.width - w - MARGIN_PX, y: viewport.height - h - MARGIN_PX, w, h };
    },
    roomForHistory: false,
  },
  {
    id: "column",
    label: "Column",
    hint: "Full height on the right, the page beside it",
    place: (viewport, navHeight) => ({ x: viewport.width - 440 - 16, y: navHeight + 16, w: 440, h: viewport.height - navHeight - 32 }),
    roomForHistory: false,
  },
  {
    id: "left",
    label: "Left column",
    hint: "Full height on the left",
    place: (viewport, navHeight) => ({ x: 16, y: navHeight + 16, w: 440, h: viewport.height - navHeight - 32 }),
    roomForHistory: false,
  },
  { id: "wide", label: "Wide", hint: "Centred, with room for history beside the chat", place: (viewport, navHeight) => centred(900, 720, viewport, navHeight), roomForHistory: true },
  { id: "focus", label: "Focus", hint: "Nearly the whole window, for long work", place: (viewport, navHeight) => centred(1240, 4000, viewport, navHeight), roomForHistory: true },
];

/** What Expand does: the Wide layout. Shrink goes back to the box it left. */
export function expandedBox(viewport: Viewport, navHeight: number): FloatBox {
  return LAYOUTS.find((layout) => layout.id === "wide")!.place(viewport, navHeight);
}

/** The first place a pane floats to: the Column layout's right edge, narrower, where the docked panel just was. */
export function defaultFloat(viewport: Viewport, navHeight: number): FloatBox {
  const h = Math.max(MIN_HEIGHT_PX, Math.min(640, viewport.height - navHeight - MARGIN_PX * 2));
  return { x: Math.max(0, viewport.width - 380 - MARGIN_PX), y: navHeight + MARGIN_PX, w: 380, h };
}

/** What storage held, or null when it is not a usable box (hand-edited, from an older build, or cut off). */
export function parseFloatBox(value: unknown): FloatBox | null {
  if (typeof value !== "object" || value === null) return null;
  const { x, y, w, h } = value as Record<string, unknown>;
  const numbers = [x, y, w, h];
  if (!numbers.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  return { x: x as number, y: y as number, w: w as number, h: h as number };
}

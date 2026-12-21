/** How wide the editor's side panels are, and the limits that keep the canvas usable. */
import type { RightTab } from "./layout";

export type PanelSide = "left" | "right";
/** The left panel has one continuous width; the right one keeps a snapped width per tab (Refresh30, M314). */
export type PanelWidths = { left: number; right: Record<RightTab, number> };

/** The widths the right panel snaps to while it is dragged; the two widest are for working in it (the AI chat) and hide the left panel on a small window. */
export const RIGHT_SNAPS = [260, 320, 420, 560, 720] as const;
/** The right panel's width once it is expanded. */
export const RIGHT_EXPANDED = RIGHT_SNAPS[RIGHT_SNAPS.length - 1];
/** The page needs at least this much room; a side panel that would take it away makes way (the left one hides). */
export const MIN_CANVAS_PX = 520;
/** The activity bar's column, which no panel can use. */
const ACTIVITY_BAR_PX = 44;
const DEFAULT_RIGHT: Record<RightTab, number> = { block: 260, document: 320, checks: 320, ai: 420, start: 380, tools: 320, outline: 320 };

export const DEFAULT_WIDTHS: PanelWidths = { left: 272, right: DEFAULT_RIGHT };
export const WIDTH_LIMITS: Record<PanelSide, readonly [number, number]> = { left: [220, 440], right: [RIGHT_SNAPS[0], RIGHT_EXPANDED] };
export const WIDTHS_STORAGE_KEY = "editor-panel-widths";
const RIGHT_TABS = Object.keys(DEFAULT_RIGHT) as RightTab[];

export function clampWidth(side: PanelSide, width: number): number {
  const [min, max] = WIDTH_LIMITS[side];
  return Math.round(Math.min(max, Math.max(min, width)));
}

/** The snap width nearest to a dragged one, among those no wider than `most`. */
export function snapRightWidth(width: number, most = Infinity): number {
  const allowed = RIGHT_SNAPS.filter((snap) => snap <= most);
  return (allowed.length ? allowed : [RIGHT_SNAPS[0]]).reduce((best, snap) => (Math.abs(snap - width) < Math.abs(best - width) ? snap : best));
}

/** The room the page has left in a window `viewportWidth` wide with these two panels open (pass 0 for a closed one). */
export function canvasRoom(viewportWidth: number, left: number, right: number): number {
  return viewportWidth - ACTIVITY_BAR_PX - left - right;
}

/** The widest right panel the window allows when the left panel is hidden: what is dragged to stays inside it. */
export function widestRight(viewportWidth: number): number {
  return canvasRoom(viewportWidth, 0, 0) - MIN_CANVAS_PX;
}

/** The widest snap that leaves the page its room with the left panel still showing, at least the narrowest. */
export function rightThatFitsBesideLeft(viewportWidth: number, left: number): number {
  return snapRightWidth(RIGHT_EXPANDED, canvasRoom(viewportWidth, left, 0) - MIN_CANVAS_PX);
}

/** The next snap width up (`1`) or down (`-1`) from the current one; the ends stay put. */
export function stepRightWidth(width: number, direction: 1 | -1, most = Infinity): number {
  const at = RIGHT_SNAPS.indexOf(snapRightWidth(width) as (typeof RIGHT_SNAPS)[number]);
  return snapRightWidth(RIGHT_SNAPS[Math.min(RIGHT_SNAPS.length - 1, Math.max(0, at + direction))], most);
}

/** The panel's width for what it shows now. */
export function widthFor(widths: PanelWidths, side: PanelSide, tab: RightTab): number {
  return side === "left" ? widths.left : widths.right[tab];
}

/** These widths with one panel resized; `null` restores that panel's default. The right panel's change belongs to its current tab. */
export function resized(widths: PanelWidths, side: PanelSide, tab: RightTab, width: number | null, mostRight = Infinity): PanelWidths {
  if (side === "left") return { ...widths, left: width === null ? DEFAULT_WIDTHS.left : clampWidth("left", width) };
  return { ...widths, right: { ...widths.right, [tab]: width === null ? DEFAULT_RIGHT[tab] : snapRightWidth(width, mostRight) } };
}

/** Reads stored widths field by field; anything missing or not a number falls back to the default. */
export function parseWidths(raw: string | null): PanelWidths {
  if (!raw) return DEFAULT_WIDTHS;
  try {
    const stored = JSON.parse(raw) as { left?: unknown; right?: unknown };
    const left = typeof stored?.left === "number" && Number.isFinite(stored.left) ? clampWidth("left", stored.left) : DEFAULT_WIDTHS.left;
    // An older version stored one number for the whole right panel; the per-tab defaults stand instead.
    const storedRight = stored?.right && typeof stored.right === "object" ? (stored.right as Record<string, unknown>) : {};
    const right = Object.fromEntries(
      RIGHT_TABS.map((tab) => [tab, typeof storedRight[tab] === "number" && Number.isFinite(storedRight[tab]) ? snapRightWidth(storedRight[tab] as number) : DEFAULT_RIGHT[tab]]),
    ) as Record<RightTab, number>;
    return { left, right };
  } catch {
    return DEFAULT_WIDTHS;
  }
}

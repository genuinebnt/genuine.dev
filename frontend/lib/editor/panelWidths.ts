/** How wide the editor's side panels are, and the limits that keep the canvas usable. */
export type PanelSide = "left" | "right";
/** One width for each side, whatever it shows, so moving between its tabs never moves the page (Refresh30, M314). */
export type PanelWidths = Record<PanelSide, number>;

/** The widths the right panel snaps to while it is dragged; the two widest are for working in it (the AI chat) and hide the left panel on a small window. */
export const RIGHT_SNAPS = [320, 420, 560, 720] as const;
/** The right panel's width once it is expanded. */
export const RIGHT_EXPANDED = RIGHT_SNAPS[RIGHT_SNAPS.length - 1];
/** The page needs at least this much room; a side panel that would take it away makes way (the left one hides). */
export const MIN_CANVAS_PX = 520;
/** The activity bar's column, which no panel can use. */
const ACTIVITY_BAR_PX = 44;

/** The right panel's default is also its narrowest: to have less of it, it is closed. */
export const DEFAULT_WIDTHS: PanelWidths = { left: 272, right: RIGHT_SNAPS[0] };
export const WIDTH_LIMITS: Record<PanelSide, readonly [number, number]> = { left: [220, 440], right: [RIGHT_SNAPS[0], RIGHT_EXPANDED] };
export const WIDTHS_STORAGE_KEY = "editor-panel-widths";

export function clampWidth(side: PanelSide, width: number): number {
  const [min, max] = WIDTH_LIMITS[side];
  return Math.round(Math.min(max, Math.max(min, width)));
}

/** The snap width nearest to a dragged one, among those no wider than `most`. */
export function snapRightWidth(width: number, most = Infinity): number {
  const allowed = RIGHT_SNAPS.filter((snap) => snap <= most);
  return (allowed.length ? allowed : [RIGHT_SNAPS[0]]).reduce((best, snap) => (Math.abs(snap - width) < Math.abs(best - width) ? snap : best));
}

/** What is left for the canvas when the editor has `roomWidth` pixels and these two panels are open (pass 0 for a closed one). */
export function canvasRoom(roomWidth: number, left: number, right: number): number {
  return roomWidth - ACTIVITY_BAR_PX - left - right;
}

/** The widest right panel the room allows when the left panel is hidden: what is dragged to stays inside it. */
export function widestRight(roomWidth: number): number {
  return canvasRoom(roomWidth, 0, 0) - MIN_CANVAS_PX;
}

/** The widest snap that leaves the page its room with the left panel still showing, at least the narrowest. */
export function rightThatFitsBesideLeft(roomWidth: number, left: number): number {
  return snapRightWidth(RIGHT_EXPANDED, canvasRoom(roomWidth, left, 0) - MIN_CANVAS_PX);
}

/** The next snap width up (`1`) or down (`-1`) from the current one; the ends stay put. */
export function stepRightWidth(width: number, direction: 1 | -1, most = Infinity): number {
  const at = RIGHT_SNAPS.indexOf(snapRightWidth(width) as (typeof RIGHT_SNAPS)[number]);
  return snapRightWidth(RIGHT_SNAPS[Math.min(RIGHT_SNAPS.length - 1, Math.max(0, at + direction))], most);
}

/** Whether the right panel is as wide as this window lets it go, which is when its button offers to narrow it. */
export function isExpanded(width: number, most: number): boolean {
  return width > DEFAULT_WIDTHS.right && width >= snapRightWidth(RIGHT_EXPANDED, most);
}

/** These widths with one panel resized; `null` restores that panel's default. */
export function resized(widths: PanelWidths, side: PanelSide, width: number | null, mostRight = Infinity): PanelWidths {
  if (width === null) return { ...widths, [side]: DEFAULT_WIDTHS[side] };
  return { ...widths, [side]: side === "left" ? clampWidth("left", width) : snapRightWidth(width, mostRight) };
}

/** Reads stored widths field by field; anything missing or not a number falls back to the default. */
export function parseWidths(raw: string | null): PanelWidths {
  if (!raw) return DEFAULT_WIDTHS;
  try {
    const stored = JSON.parse(raw) as Partial<Record<PanelSide, unknown>> | null;
    const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
    const left = number(stored?.left);
    // An earlier version kept a right width for each tab; none of them is the one the owner would now expect.
    const right = number(stored?.right);
    return { left: left === null ? DEFAULT_WIDTHS.left : clampWidth("left", left), right: right === null ? DEFAULT_WIDTHS.right : snapRightWidth(right) };
  } catch {
    return DEFAULT_WIDTHS;
  }
}

/** How wide the editor's side panels are, and the limits that keep the canvas usable. */
import type { RightTab } from "./layout";

export type PanelSide = "left" | "right";
/** The left panel has one continuous width; the right one keeps a snapped width per tab (Refresh30, M314). */
export type PanelWidths = { left: number; right: Record<RightTab, number> };

/** The three widths the right panel snaps to while it is dragged. */
export const RIGHT_SNAPS = [260, 320, 420] as const;
const DEFAULT_RIGHT: Record<RightTab, number> = { block: 260, document: 320, checks: 320, ai: 420, tools: 320, outline: 320 };

export const DEFAULT_WIDTHS: PanelWidths = { left: 272, right: DEFAULT_RIGHT };
export const WIDTH_LIMITS: Record<PanelSide, readonly [number, number]> = { left: [220, 440], right: [RIGHT_SNAPS[0], RIGHT_SNAPS[RIGHT_SNAPS.length - 1]] };
export const WIDTHS_STORAGE_KEY = "editor-panel-widths";
const RIGHT_TABS = Object.keys(DEFAULT_RIGHT) as RightTab[];

export function clampWidth(side: PanelSide, width: number): number {
  const [min, max] = WIDTH_LIMITS[side];
  return Math.round(Math.min(max, Math.max(min, width)));
}

/** The snap width nearest to a dragged one. */
export function snapRightWidth(width: number): number {
  return RIGHT_SNAPS.reduce((best, snap) => (Math.abs(snap - width) < Math.abs(best - width) ? snap : best));
}

/** The next snap width up (`1`) or down (`-1`) from the current one; the ends stay put. */
export function stepRightWidth(width: number, direction: 1 | -1): number {
  const at = RIGHT_SNAPS.indexOf(snapRightWidth(width) as (typeof RIGHT_SNAPS)[number]);
  return RIGHT_SNAPS[Math.min(RIGHT_SNAPS.length - 1, Math.max(0, at + direction))];
}

/** The panel's width for what it shows now. */
export function widthFor(widths: PanelWidths, side: PanelSide, tab: RightTab): number {
  return side === "left" ? widths.left : widths.right[tab];
}

/** These widths with one panel resized; `null` restores that panel's default. The right panel's change belongs to its current tab. */
export function resized(widths: PanelWidths, side: PanelSide, tab: RightTab, width: number | null): PanelWidths {
  if (side === "left") return { ...widths, left: width === null ? DEFAULT_WIDTHS.left : clampWidth("left", width) };
  return { ...widths, right: { ...widths.right, [tab]: width === null ? DEFAULT_RIGHT[tab] : snapRightWidth(width) } };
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

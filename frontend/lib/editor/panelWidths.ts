/** How wide the editor's side panels are, and the limits that keep the canvas usable. */

export type PanelSide = "left" | "right";
export type PanelWidths = Record<PanelSide, number>;

export const DEFAULT_WIDTHS: PanelWidths = { left: 272, right: 330 };
export const WIDTH_LIMITS: Record<PanelSide, readonly [number, number]> = { left: [220, 440], right: [300, 560] };
export const WIDTHS_STORAGE_KEY = "editor-panel-widths";

export function clampWidth(side: PanelSide, width: number): number {
  const [min, max] = WIDTH_LIMITS[side];
  return Math.round(Math.min(max, Math.max(min, width)));
}

/** Reads stored widths field by field; anything missing or not a number falls back to the default. */
export function parseWidths(raw: string | null): PanelWidths {
  if (!raw) return DEFAULT_WIDTHS;
  try {
    const stored = JSON.parse(raw) as Partial<Record<PanelSide, unknown>>;
    const read = (side: PanelSide) => (typeof stored?.[side] === "number" && Number.isFinite(stored[side]) ? clampWidth(side, stored[side] as number) : DEFAULT_WIDTHS[side]);
    return { left: read("left"), right: read("right") };
  } catch {
    return DEFAULT_WIDTHS;
  }
}

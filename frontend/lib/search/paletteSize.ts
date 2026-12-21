/** ⌘K's size: dragged by an edge or corner, kept between visits, never smaller than it can be read or larger than the window. */

export type PaletteSize = { w: number; h: number };
export type Edge = "e" | "w" | "s" | "se" | "sw";

export const MIN_SIZE: PaletteSize = { w: 480, h: 320 };
export const SNAP = 8;
/** The palette sits this far below the window's top, and keeps this much clear below it. */
export const TOP_GAP = 110;
const BOTTOM_GAP = 30;
const STORAGE_KEY = "sp-size";

const snap = (value: number) => Math.round(value / SNAP) * SNAP;

/** Between the readable minimum and 90% of the window's width, and the room under the palette's top. */
export function clampSize(size: PaletteSize, viewport: PaletteSize): PaletteSize {
  const maxW = Math.max(MIN_SIZE.w, Math.floor(viewport.w * 0.9));
  const maxH = Math.max(MIN_SIZE.h, viewport.h - TOP_GAP - BOTTOM_GAP);
  return {
    w: Math.min(maxW, Math.max(MIN_SIZE.w, snap(size.w))),
    h: Math.min(maxH, Math.max(MIN_SIZE.h, snap(size.h))),
  };
}

/**
 * The size after dragging `edge` by (dx, dy). The palette stays centred, so a side edge moves both sides
 * and width changes by twice the drag; its top stays put, so only the bottom edge moves.
 */
export function resizeBy(start: PaletteSize, edge: Edge, dx: number, dy: number, viewport: PaletteSize): PaletteSize {
  const grows = edge.includes("e") ? 1 : edge.includes("w") ? -1 : 0;
  return clampSize(
    { w: start.w + grows * 2 * dx, h: edge.includes("s") ? start.h + dy : start.h },
    viewport,
  );
}

export function readStoredSize(storage: Pick<Storage, "getItem"> | null): PaletteSize | null {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "null");
    if (parsed && typeof parsed === "object") {
      const { w, h } = parsed as Record<string, unknown>;
      if (typeof w === "number" && typeof h === "number" && Number.isFinite(w) && Number.isFinite(h)) return { w, h };
    }
  } catch {
    // Unreadable or blocked storage: the palette just opens at its default size.
  }
  return null;
}

export function storeSize(storage: Pick<Storage, "setItem" | "removeItem"> | null, size: PaletteSize | null): void {
  try {
    if (size) storage?.setItem(STORAGE_KEY, JSON.stringify(size));
    else storage?.removeItem(STORAGE_KEY);
  } catch {
    // Storage is full or blocked: the size lasts for this visit only.
  }
}

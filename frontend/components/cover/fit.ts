import { H, TOP, W, WIDE } from "./motifs/draw";

/** Where a drawing paints over its whole cycle: left, top, right, bottom in the canvas's own units. */
export type CanvasBox = readonly [left: number, top: number, right: number, bottom: number];

export type Canvas = "wide" | "narrow";

const CANVAS_WIDTH: Record<Canvas, number> = { wide: WIDE, narrow: W };
const CANVAS_HEIGHT = H - 2 * TOP;
/** Air kept around the drawing, so strokes and glows are not cut by the frame. */
const MARGIN = 10;
/** How much closer than the whole canvas the crop may come: a lone box would otherwise be blown up into a slab. */
const MAX_ZOOM = 2.2;

/**
 * The `viewBox` that frames a drawing: its measured extent plus a margin, centred, never closer than
 * `MAX_ZOOM`. Most motifs sit in a band of their canvas; cropping to it makes the art fill the card
 * instead of floating in empty space. Without a measurement (a new motif before `cover-sheet/fit.mjs` runs) the whole canvas is shown.
 */
export function fittedViewBox(canvas: Canvas, measured: CanvasBox | undefined): string {
  const width = CANVAS_WIDTH[canvas];
  if (!measured) return `0 ${TOP} ${width} ${CANVAS_HEIGHT}`;
  const [left, top, right, bottom] = measured;
  const fitWidth = Math.min(width, Math.max(right - left + 2 * MARGIN, width / MAX_ZOOM));
  const fitHeight = Math.min(CANVAS_HEIGHT, Math.max(bottom - top + 2 * MARGIN, CANVAS_HEIGHT / MAX_ZOOM));
  const centreX = (left + right) / 2;
  const centreY = (top + bottom) / 2;
  const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));
  const x = clamp(centreX - fitWidth / 2, 0, width - fitWidth);
  const y = clamp(centreY - fitHeight / 2, TOP, TOP + CANVAS_HEIGHT - fitHeight);
  return `${+x.toFixed(1)} ${+y.toFixed(1)} ${+fitWidth.toFixed(1)} ${+fitHeight.toFixed(1)}`;
}

/** Drawn on circles, which the wide canvas's horizontal spread would squash into ellipses. */
const ROUND_MOTIFS: ReadonlySet<string> = new Set(["conc-event-loop", "conc-spinlock", "rust-trait", "ds-list-cycle", "vec-lsh", "tip-focus"]);
/** A drawing at most this much wider than tall counts as compact. */
const COMPACT_ASPECT = 1.5;
/** and no wider than this share of the canvas, so it stays clear of the badge in the card's top-left corner. */
const COMPACT_SHARE_OF_WIDTH = 0.65;

/**
 * Whether a motif keeps its own proportions in every frame. A compact drawing (a ring, a stack, a graph of a few nodes)
 * is shown on the narrow canvas even in a wide card, where it is centred in the whole frame; spreading it across the
 * wide canvas would stretch it into a flat band and leave the rest of the card empty.
 */
export function isCompact(motif: string, narrow: CanvasBox | undefined): boolean {
  if (ROUND_MOTIFS.has(motif)) return true;
  if (!narrow) return false;
  const [left, top, right, bottom] = narrow;
  return (right - left) / Math.max(1, bottom - top) <= COMPACT_ASPECT && right - left <= W * COMPACT_SHARE_OF_WIDTH;
}

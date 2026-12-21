/**
 * The point of an uploaded cover image that matters (`metadata.coverFocus`), as percentages
 * of the image from its top-left corner. Every crop of the cover (card, tile, tall phone card,
 * the 1.91:1 share image) keeps this point in frame through `object-position`.
 */

export type CoverFocus = { x: number; y: number };

/** The middle of the image: what a cover shows when no point was set. */
export const CENTER_FOCUS: CoverFocus = { x: 50, y: 50 };

/** The crops the editor previews, as the board draws them (M357). `ratio` is width over height. */
export const COVER_CROPS = [
  { id: "card", label: "16:9", ratio: 16 / 9 },
  { id: "tile", label: "1:1", ratio: 1 },
  { id: "tall", label: "tall", ratio: 3 / 5 },
  { id: "share", label: "share image", ratio: 1200 / 630 },
] as const;

const clampPercent = (value: number): number => Math.min(100, Math.max(0, Math.round(value)));

/** The stored focal point, or `null` when none is stored or it is not two numbers. */
export function parseCoverFocus(value: unknown): CoverFocus | null {
  if (typeof value !== "object" || value === null) return null;
  const { x, y } = value as Record<string, unknown>;
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x: clampPercent(x), y: clampPercent(y) };
}

/** The point a tap or click at (`clientX`, `clientY`) sets on an image drawn in `frame`. */
export function focusFromTap(frame: { left: number; top: number; width: number; height: number }, clientX: number, clientY: number): CoverFocus {
  if (frame.width <= 0 || frame.height <= 0) return CENTER_FOCUS;
  return {
    x: clampPercent(((clientX - frame.left) / frame.width) * 100),
    y: clampPercent(((clientY - frame.top) / frame.height) * 100),
  };
}

/** `focus` moved by `dx`, `dy` percentage points, kept inside the image (the arrow keys). */
export function nudgeFocus(focus: CoverFocus, dx: number, dy: number): CoverFocus {
  return { x: clampPercent(focus.x + dx), y: clampPercent(focus.y + dy) };
}

/**
 * The `object-position` value that keeps `focus` in frame, for an image drawn with `object-fit: cover`.
 * A point at x% of the image lands at x% of the frame, so it stays inside every crop whatever the
 * frame's shape; that needs no image size, which a card on a list page does not have.
 */
export function objectPosition(focus: CoverFocus | null): string {
  const point = focus ?? CENTER_FOCUS;
  return `${point.x}% ${point.y}%`;
}

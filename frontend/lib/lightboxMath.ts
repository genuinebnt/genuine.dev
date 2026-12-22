export const MIN_ZOOM = 1;
export const MAX_ZOOM = 5;

/** The picture shown after stepping `by` from `index`, wrapping round the article's pictures. */
export function stepPicture(index: number, by: 1 | -1, count: number): number {
  return count === 0 ? 0 : (index + by + count) % count;
}

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/** The zoom after two fingers move from `startGap` to `gap` pixels apart, starting from `startZoom`. */
export function pinchZoom(startZoom: number, startGap: number, gap: number): number {
  return startGap > 0 ? clampZoom(startZoom * (gap / startGap)) : startZoom;
}

/** What names a picture: its figure caption, else its alt text; empty when it has neither. */
export function pictureCaption(figcaption: string | null | undefined, alt: string | null | undefined): string {
  return (figcaption?.trim() || alt?.trim() || "");
}

export type Size = { width: number; height: number };

/** The share of its drawn size at which a diagram's small lettering is still comfortable. */
const READABLE_SCALE = 0.85;

/** The zoom a drawing opens at: enough to read its lettering, when fitting it to the screen made that too small. */
export function readableZoom(natural: Size, fitted: Size): number {
  return fitted.width > 0 ? clampZoom((natural.width * READABLE_SCALE) / fitted.width) : MIN_ZOOM;
}

/** Keeps a zoomed picture over the screen: it moves only as far as the part of it that is out of view. */
export function clampPan(pan: { x: number; y: number }, zoom: number, fitted: Size, stage: Size): { x: number; y: number } {
  const reach = (picture: number, room: number) => Math.max(0, (picture * zoom - room) / 2);
  const within = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));
  return { x: within(pan.x, reach(fitted.width, stage.width)), y: within(pan.y, reach(fitted.height, stage.height)) };
}

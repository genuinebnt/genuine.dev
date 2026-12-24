export const MIN_ZOOM = 1;
export const MAX_ZOOM = 5;

/** The picture shown after stepping `by` from `index`, wrapping round the article's pictures. */
export function stepPicture(index: number, by: 1 | -1, count: number): number {
  return count === 0 ? 0 : (index + by + count) % count;
}

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/** What names a picture: its figure caption, else its alt text; empty when it has neither. */
export function pictureCaption(figcaption: string | null | undefined, alt: string | null | undefined): string {
  return (figcaption?.trim() || alt?.trim() || "");
}

export type Size = { width: number; height: number };

/** The share of its drawn size at which a diagram's small lettering is still comfortable. */
const READABLE_SCALE = 0.85;

/** The zoom a drawing opens at: enough to read its lettering, when fitting it to the screen made that too small, and never smaller than the page has it (`onPage` wide). */
export function readableZoom(natural: Size, fitted: Size, onPage = 0): number {
  return fitted.width > 0 ? clampZoom(Math.max(natural.width * READABLE_SCALE, onPage) / fitted.width) : MIN_ZOOM;
}

/** How much larger a drawing has to come out turned before it is worth turning the phone for. */
const WORTH_TURNING = 1.3;

/** Whether a drawing too wide for an upright screen is shown lying on its side, where it has the screen's length. */
export function liesOnItsSide(natural: Size, screen: Size): boolean {
  const fit = (room: Size) => Math.min(1, room.width / natural.width, room.height / natural.height);
  const upright = fit(screen);
  return screen.height > screen.width && upright < 1 && fit({ width: screen.height, height: screen.width }) > upright * WORTH_TURNING;
}

/** Keeps a zoomed picture over the screen: it moves only as far as the part of it that is out of view. */
export function clampPan(pan: { x: number; y: number }, zoom: number, fitted: Size, stage: Size): { x: number; y: number } {
  const reach = (picture: number, room: number) => Math.max(0, (picture * zoom - room) / 2);
  const within = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));
  return { x: within(pan.x, reach(fitted.width, stage.width)), y: within(pan.y, reach(fitted.height, stage.height)) };
}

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

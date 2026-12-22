/** A camera over a drawing, as plain numbers: `k` is the zoom, `x` and `y` move the drawing's origin away from the centre it is seen around, in pixels. */
export type CameraView = { k: number; x: number; y: number };
export type Point = { x: number; y: number };

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 3;

const clampZoom = (k: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));

/** Zooms by `factor`, as far as `clamp` lets it, and keeps the point of the drawing under `at` (measured from the centre) where it is. */
export function zoomAround(view: CameraView, factor: number, at: Point, clamp = clampZoom): CameraView {
  const k = clamp(view.k * factor);
  return { k, x: at.x - ((at.x - view.x) / view.k) * k, y: at.y - ((at.y - view.y) / view.k) * k };
}

const middle = ([a, b]: readonly [Point, Point]): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const gap = ([a, b]: readonly [Point, Point]) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));

/** The view while two fingers hold the drawing: what was between them stays between them, as they spread, close and move. */
export function pinchView(start: CameraView, from: readonly [Point, Point], to: readonly [Point, Point], clamp = clampZoom): CameraView {
  const held = middle(from);
  const now = middle(to);
  const zoomed = zoomAround(start, gap(to) / gap(from), held, clamp);
  return { ...zoomed, x: zoomed.x + now.x - held.x, y: zoomed.y + now.y - held.y };
}

/** Where shapes start to shrink, and the smallest share of their size they keep. */
const FULL_SIZE_FROM = 0.6;
const SMALLEST = 0.55;

/** The share of its size a page is drawn at. Shapes keep one size on screen, so far out they would lie on top of each other. */
export const drawnScale = (zoom: number): number => Math.min(1, Math.max(SMALLEST, zoom / FULL_SIZE_FROM));

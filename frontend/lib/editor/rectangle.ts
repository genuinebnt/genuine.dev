import type { Box } from "./blockRange";

/** How far beyond the pane an end that is scrolled away is drawn, so that its line stays out of sight. */
const BEYOND_PX = 8;

/**
 * Where the fill and the top, bottom, left and right lines of `box` go, each a one-pixel square moved and stretched. The
 * corners fall on whole device pixels, `density` to each CSS pixel, which keeps the lines sharp.
 */
export function rectangleTransforms(box: Box, paneHeight: number, density: number): string[] {
  const whole = (at: number) => Math.round(at * density) / density;
  const left = whole(box.left);
  const top = whole(Math.max(box.top, -BEYOND_PX));
  const width = Math.max(1, whole(box.right) - left);
  const height = Math.max(1, whole(Math.min(box.bottom, paneHeight + BEYOND_PX)) - top);
  const piece = (x: number, y: number, across: number, down: number) => `translate(${x}px, ${y}px) scale(${across}, ${down})`;
  return [piece(left, top, width, height), piece(left, top, width, 1), piece(left, top + height - 1, width, 1), piece(left, top, 1, height), piece(left + width - 1, top, 1, height)];
}

/** Draws `box` with the five pieces inside `pane`, whose top left corner it is measured from. */
export function drawRectangle(pane: HTMLElement, box: Box, paneHeight: number): void {
  const transforms = rectangleTransforms(box, paneHeight, window.devicePixelRatio);
  for (const [index, piece] of [...pane.children].entries()) (piece as HTMLElement).style.transform = transforms[index];
}

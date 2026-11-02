/**
 * Zen's focused paragraph, kept pure so it is testable without a browser.
 */

/** A paragraph's top and bottom, in viewport pixels. */
export type Span = { top: number; bottom: number };

/**
 * The paragraph being read: the one crossing the reading line, else the nearest
 * to it. The line sits a little above the middle, where eyes rest on a page.
 * `-1` for no paragraphs.
 */
export function paragraphAt(spans: Span[], viewportHeight: number): number {
  const line = viewportHeight * 0.42;
  let best = -1;
  let bestDistance = Infinity;
  spans.forEach((span, index) => {
    const distance = span.top > line ? span.top - line : span.bottom < line ? line - span.bottom : 0;
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}

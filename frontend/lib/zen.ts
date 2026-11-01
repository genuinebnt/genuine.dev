/**
 * Zen reading's arithmetic, kept pure so the bar and the focused paragraph are
 * testable without a browser.
 */

/** How far through the page the reader is, 0–100. A page that doesn't scroll is read. */
export function readProgress(scrollTop: number, scrollHeight: number, clientHeight: number): number {
  const max = scrollHeight - clientHeight;
  if (max <= 0) return 100;
  return Math.min(100, Math.max(0, (scrollTop / max) * 100));
}

/** Minutes of reading left, never shown as zero while any of the page is left. */
export function minutesLeft(readingMin: number, progress: number): number {
  if (progress >= 100) return 0;
  return Math.max(1, Math.ceil(readingMin * (1 - progress / 100)));
}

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

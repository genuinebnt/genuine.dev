/** The element whose reading the header measures, when the page has one (article pages). */
export const READING_TARGET_ID = "reading-target";

/** Progress through an article. One with no height has not been laid out yet, which says nothing about how far anyone has read. */
export function articleProgress(rect: { top: number; bottom: number }, height: number, viewport: number): number {
  if (height <= 0) return 0;
  const total = height - viewport;
  if (total <= 0) {
    if (rect.bottom <= viewport) return 100;
    if (rect.top <= 0) return 50;
    return 0;
  }
  return Math.min(100, Math.max(0, (-rect.top / total) * 100));
}

/** How far down a scrolling box is, 0–100; 0 when everything in it fits. */
export function scrolledShare({ scrollTop, scrollHeight, clientHeight }: Pick<Element, "scrollTop" | "scrollHeight" | "clientHeight">): number {
  const max = scrollHeight - clientHeight;
  return max > 0 ? Math.min(100, Math.max(0, (scrollTop / max) * 100)) : 0;
}

/**
 * How far through the page the reader is, 0–100: through the article where there is one, otherwise down the page, or
 * down its `data-page-scroll` pane where the window itself does not scroll (the editor).
 */
export function pageProgress(): number {
  const target = document.getElementById(READING_TARGET_ID);
  if (target) return articleProgress(target.getBoundingClientRect(), target.offsetHeight, window.innerHeight);
  return scrolledShare(document.querySelector("[data-page-scroll]") ?? document.documentElement);
}

/** The colour the bar's tip takes for the stretch of the gradient it is crossing. */
export function progressTipColor(percent: number): string {
  if (percent < 30) return "var(--acc)";
  if (percent < 55) return "var(--vio)";
  if (percent < 80) return "var(--fnc)";
  return "var(--grn)";
}

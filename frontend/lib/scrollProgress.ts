import { findScrollRoot } from "./scrollRoot";

/** The element whose reading the header measures, when the page has one (article pages). */
export const READING_TARGET_ID = "reading-target";

/**
 * Progress through an article that scrolls inside its own panel. An article with no height has
 * not been laid out yet, which says nothing about how far anyone has read.
 */
export function elementScrollProgress(scrollTop: number, scrollHeight: number, clientHeight: number): number {
  if (scrollHeight <= 0) return 0;
  const max = scrollHeight - clientHeight;
  if (max <= 0) return 100;
  return Math.min(100, Math.max(0, (scrollTop / max) * 100));
}

/** Progress through an article that scrolls with the window; the same rule for an article not yet laid out. */
export function windowScrollProgress(rect: { top: number; bottom: number }, height: number, viewport: number): number {
  if (height <= 0) return 0;
  const total = height - viewport;
  if (total <= 0) {
    if (rect.bottom <= viewport) return 100;
    if (rect.top <= 0) return 50;
    return 0;
  }
  return Math.min(100, Math.max(0, (-rect.top / total) * 100));
}

/**
 * How far through the page the reader is, 0–100. On an article that is progress through
 * the article itself, which may scroll inside a panel rather than the window; elsewhere
 * it is the window's scroll position.
 */
export function pageProgress(): number {
  const target = document.getElementById(READING_TARGET_ID);
  if (target) {
    const scrollRoot = findScrollRoot(target);
    if (scrollRoot === window) return windowScrollProgress(target.getBoundingClientRect(), target.offsetHeight, window.innerHeight);
    const panel = scrollRoot as HTMLElement;
    return elementScrollProgress(panel.scrollTop, panel.scrollHeight, panel.clientHeight);
  }
  const doc = document.documentElement;
  const max = doc.scrollHeight - doc.clientHeight;
  return max > 0 ? Math.min(100, (doc.scrollTop / max) * 100) : 0;
}

/** The colour the bar's tip takes for the stretch of the gradient it is crossing. */
export function progressTipColor(percent: number): string {
  if (percent < 30) return "var(--acc)";
  if (percent < 55) return "var(--vio)";
  if (percent < 80) return "var(--fnc)";
  return "var(--grn)";
}

import { findScrollRoot } from "./scrollRoot";

/** The element whose reading the header measures, when the page has one (article pages). */
export const READING_TARGET_ID = "reading-target";

function progressForElementScroll(scrollEl: HTMLElement): number {
  const max = scrollEl.scrollHeight - scrollEl.clientHeight;
  if (max <= 0) return 100;
  return Math.min(100, Math.max(0, (scrollEl.scrollTop / max) * 100));
}

function progressForWindowScroll(target: HTMLElement): number {
  const rect = target.getBoundingClientRect();
  const viewport = window.innerHeight;
  const total = target.offsetHeight - viewport;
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
    return scrollRoot === window ? progressForWindowScroll(target) : progressForElementScroll(scrollRoot as HTMLElement);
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

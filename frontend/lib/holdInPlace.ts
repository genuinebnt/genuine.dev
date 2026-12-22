/**
 * Keeps `element` where it is on screen while what is above it changes height: a list that
 * keeps one row open would otherwise slide the pressed row away from under the pointer as
 * the row above it closes.
 */
export function holdInPlace(element: Element, forMs: number): void {
  const top = element.getBoundingClientRect().top;
  const started = performance.now();
  const step = (now: number) => {
    const moved = element.getBoundingClientRect().top - top;
    if (moved !== 0) window.scrollBy({ top: moved, behavior: "instant" });
    if (now - started < forMs) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

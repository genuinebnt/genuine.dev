/** What scrolls `element`: the element itself, or the nearest box around it that does. */
export function scrollerOf(element: HTMLElement): HTMLElement {
  for (let box: HTMLElement | null = element; box; box = box.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(box).overflowY)) return box;
  }
  return element;
}

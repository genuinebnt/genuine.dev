/** The top and bottom of what scrolls around `element`, on the screen: a list that opens past them is cut off. */
export function scrollEdges(element: HTMLElement): { top: number; bottom: number } {
  let scroller = element.parentElement;
  while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
  const box = scroller?.getBoundingClientRect();
  return { top: Math.max(0, box?.top ?? 0), bottom: Math.min(window.innerHeight, box?.bottom ?? window.innerHeight) };
}

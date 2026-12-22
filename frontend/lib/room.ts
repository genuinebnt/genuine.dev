/**
 * The width the page has: the window less a docked side panel (the body's padding). It is the number `@container room` measures,
 * for the script that has to decide the same things the stylesheet does (`hooks/useRoomWidth.ts` keeps it current).
 */
export function roomWidth(): number {
  const style = getComputedStyle(document.body);
  return document.body.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
}

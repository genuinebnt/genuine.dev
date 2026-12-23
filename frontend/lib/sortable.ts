/** Where a row of a list lands while it is dragged up or down, and how far the others move aside. Distances in CSS pixels. */

export type Span = { top: number; bottom: number };

/** The place row `from` takes when it has moved by `dy`: past every row whose middle its leading edge has crossed, and never above `first`. */
export function landing(rows: readonly Span[], from: number, dy: number, first = 0): number {
  const middle = (row: Span) => (row.top + row.bottom) / 2;
  let to = from;
  if (dy > 0) while (to + 1 < rows.length && rows[from].bottom + dy > middle(rows[to + 1])) to += 1;
  else while (to - 1 >= first && rows[from].top + dy < middle(rows[to - 1])) to -= 1;
  return to;
}

/** How far row `index` stands from its own place while row `from` would land at `to`. */
export function aside(rows: readonly Span[], index: number, from: number, to: number): number {
  if (index === from) return to > from ? rows[to].bottom - rows[from].bottom : rows[to].top - rows[from].top;
  const [low, high] = to > from ? [from + 1, to] : [to, from - 1];
  if (index < low || index > high) return 0;
  // The room the dragged row leaves: itself and the gap to its neighbour.
  const room = from + 1 < rows.length ? rows[from + 1].top - rows[from].top : rows[from].bottom - rows[from - 1].bottom;
  return to > from ? -room : room;
}

/** Moves one entry to a new position; out-of-range or no-op moves return the list unchanged. */
export function moveEntry<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** How fast the page scrolls, in pixels a frame, with the pointer `y` from the top of a window `height` tall. Faster nearer to the edge. */
export function edgeScroll(y: number, height: number, zone = 96, most = 12): number {
  if (y < zone) return -most * Math.min(1, (zone - y) / zone);
  if (y > height - zone) return most * Math.min(1, (y - height + zone) / zone);
  return 0;
}

/** The arrow keys on a row's handle, so the order is reachable without a pointer. */
export function moveByKey(event: Pick<KeyboardEvent, "key" | "preventDefault">, index: number, onMove: (from: number, to: number) => void) {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
  event.preventDefault();
  onMove(index, index + (event.key === "ArrowUp" ? -1 : 1));
}

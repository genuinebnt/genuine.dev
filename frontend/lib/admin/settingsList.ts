/** One way to order a settings list: its id, the words on the sort control and the comparison. */
export type ListSort<T> = { id: string; label: string; compare: (a: T, b: T) => number };

/** Keeps the rows whose text holds every word typed (any case), then orders them; the input is never changed. */
export function filterAndSort<T>(items: T[], query: string, haystack: (item: T) => string, compare?: (a: T, b: T) => number): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const kept = words.length === 0 ? items.slice() : items.filter((item) => words.every((word) => haystack(item).toLowerCase().includes(word)));
  return compare ? kept.sort(compare) : kept;
}

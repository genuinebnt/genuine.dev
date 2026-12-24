/**
 * Puts prefixes in front of whatever title the page sets. The page stays the source of the
 * title (a route change writes a new one), so the keeper re-reads it and prefixes again
 * rather than restoring a stale copy. Each thing that wants to show state in the tab (a
 * running assistant) owns a named layer, so one never overwrites another.
 */
export function createTitleKeeper(read: () => string, write: (title: string) => void) {
  let base = read();
  let written = base;
  const layers = new Map<string, string>();

  const publish = () => {
    written = [...layers.values(), base].join(" — ");
    if (read() !== written) write(written);
  };

  return {
    /** Call when the document title may have changed; adopts a title the page set and re-applies the prefixes. */
    pageTitleMayHaveChanged() {
      if (read() === written) return;
      base = read();
      publish();
    },
    setPrefix(next: string | null, layer: string) {
      if (next === (layers.get(layer) ?? null)) return;
      this.pageTitleMayHaveChanged();
      if (next === null) layers.delete(layer);
      else layers.set(layer, next);
      publish();
    },
  };
}

/** The one keeper for this page's tab, so everything that shows state there shares it. Browser only. */
let sharedKeeper: ReturnType<typeof createTitleKeeper> | null = null;
export function tabTitleKeeper() {
  if (sharedKeeper) return sharedKeeper;
  const keeper = createTitleKeeper(() => document.title, (title) => (document.title = title));
  // Never disconnected: the keeper lives as long as the page does.
  new MutationObserver(() => keeper.pageTitleMayHaveChanged()).observe(document.head, { childList: true, subtree: true, characterData: true });
  sharedKeeper = keeper;
  return keeper;
}

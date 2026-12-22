import { useEffect, useRef } from "react";
import { provideContext, refreshContext } from "../lib/agent/context";

/** What a page is showing: its range, its filter, its month. `outside` says whether `text` holds words the owner did not write. */
export type PageContext = { id: string; label: string; tip?: string; text: string; outside: boolean };

/**
 * Hands the assistant what this page is showing as one chip the owner can remove; `null` while the page shows nothing more than its
 * address says. `text` is what a message carries. A removed chip stays removed while `id` is the same, whatever the page shows next.
 */
export function usePageContext(item: PageContext | null): void {
  const latest = useRef(item);
  const { id, label, tip, text, outside = false } = item ?? {};
  useEffect(() => {
    latest.current = id === undefined || label === undefined || text === undefined ? null : { id, label, tip, text, outside };
    refreshContext();
  }, [id, label, tip, text, outside]);
  useEffect(
    () =>
      provideContext(() => {
        const { current } = latest;
        return current ? [{ ...current, text: () => current.text, outside: () => current.outside }] : [];
      }),
    [],
  );
}

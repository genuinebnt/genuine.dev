"use client";

import { useEffect, useState } from "react";
import type { Suggestion } from "./suggest";

export const SUGGEST_DEBOUNCE_MS = 140;

/**
 * Suggestions from a remote source for the typed text: waits for a pause in typing, aborts the request a newer
 * keystroke makes stale, and reports `pending` so the list can say it is still looking.
 */
export function useRemoteSuggestions(
  query: string,
  fetchSuggestions: ((query: string, signal: AbortSignal) => Promise<Suggestion[]>) | undefined,
): { items: Suggestion[]; pending: boolean } {
  const [state, setState] = useState<{ query: string; items: Suggestion[] }>({ query: "", items: [] });
  const wanted = query.trim();

  useEffect(() => {
    if (!fetchSuggestions || !wanted) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetchSuggestions(wanted, controller.signal).then(
        (items) => !controller.signal.aborted && setState({ query: wanted, items }),
        () => undefined,
      );
    }, SUGGEST_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [wanted, fetchSuggestions]);

  if (!fetchSuggestions || !wanted) return { items: [], pending: false };
  return { items: state.query === wanted ? state.items : [], pending: state.query !== wanted };
}

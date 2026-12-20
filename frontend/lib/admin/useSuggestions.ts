"use client";

import { useCallback, useEffect, useState } from "react";
import { getSuggestions, noSuggestions, type Suggestions } from "./suggestions";

/** What the site proposes next, asked once when a page opens and again after the owner takes one. A failure shows no ghost. */
export function useSuggestions(): { suggestions: Suggestions; refresh: () => void } {
  const [suggestions, setSuggestions] = useState<Suggestions>(noSuggestions);
  const refresh = useCallback(() => {
    void getSuggestions().then(setSuggestions, () => setSuggestions(noSuggestions));
  }, []);
  useEffect(refresh, [refresh]);
  return { suggestions, refresh };
}

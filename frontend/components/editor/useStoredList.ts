"use client";

import { useCallback, useEffect, useState } from "react";
import { parseSlugList } from "../../lib/editor/recents";

/** A list of slugs kept in this browser: empty on the server and first paint, read after mount, written on every change. */
export function useStoredList(key: string): [string[], (update: (current: string[]) => string[]) => void] {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    try {
      setList(parseSlugList(localStorage.getItem(key)));
    } catch {
      // Storage blocked: the list lives for this visit only.
    }
  }, [key]);
  const change = useCallback(
    (update: (current: string[]) => string[]) => {
      setList((current) => {
        const next = update(current);
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // Storage blocked: the change holds for this visit only.
        }
        return next;
      });
    },
    [key],
  );
  return [list, change];
}

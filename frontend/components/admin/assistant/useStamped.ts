import { useCallback, useState } from "react";

/** The last thing that went wrong on a screen, with when, so that the same thing happening again is a new card and not the closed one. */
export function useStamped<T>() {
  const [last, setLast] = useState<{ what: T; at: number } | null>(null);
  const set = useCallback((what: T | null) => setLast(what === null ? null : { what, at: Date.now() }), []);
  return [last, set] as const;
}

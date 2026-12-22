"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { justChanged, marksVersion, onSiteChange, subscribeMarks, type Change, type Topic } from "../lib/live/changes";

/**
 * Runs `reload` when the assistant changes data of one of these kinds, so the page shows it without a reload. `reload` must
 * leave the page as it is around the data: scroll, filters, selection and anything half typed stay.
 */
export function useSiteChanges(topics: readonly Topic[], reload: (changes: Change[]) => unknown): void {
  const latest = useRef(reload);
  useEffect(() => {
    latest.current = reload;
  });
  // The list is written inline at each call, so it is compared by what it holds.
  const key = topics.join(" ");
  useEffect(() => onSiteChange(key.split(" ") as Topic[], (changes) => void latest.current(changes)), [key]);
}

/**
 * What a list asks of each row: `{...changed(item.slug)}` marks the row for a moment after the assistant changed it
 * (`[data-changed]`, `styles/_live.scss`).
 */
export function useChangedMark(): (...ids: (string | null | undefined)[]) => { "data-changed"?: true } {
  useSyncExternalStore(subscribeMarks, marksVersion, () => 0);
  return (...ids) => (justChanged(...ids) ? { "data-changed": true } : {});
}

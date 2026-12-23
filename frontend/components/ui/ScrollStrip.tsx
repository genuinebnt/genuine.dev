"use client";

import { useEffect, useRef, type FocusEvent, type ReactNode } from "react";
import { useEdgeFade } from "../../hooks/useEdgeFade";
import { motionIsReduced } from "../../lib/motion";

/** Centres `item`, so the neighbours on both sides show. The row alone moves: `scrollIntoView` would move the page too. */
export function bringIntoView(row: HTMLElement, item: HTMLElement, smooth: boolean) {
  const from = row.getBoundingClientRect();
  const at = item.getBoundingClientRect();
  const by = at.left + at.width / 2 - (from.left + from.width / 2);
  row.scrollBy({ left: by, behavior: smooth && !motionIsReduced() ? "smooth" : "instant" });
}

/**
 * A row that scrolls sideways when it does not fit (topic chips): the edge fades only while there is more past it, and the
 * selected item is brought into view. `selected` names that item, so the row follows it when it changes.
 */
export default function ScrollStrip({ label, selected, className, children }: {
  /** Left out where a labelled `nav` is already around the row. */
  label?: string;
  selected?: string | null;
  className?: string;
  children: ReactNode;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  useEdgeFade(strip, "x");

  useEffect(() => {
    const row = strip.current;
    const item = row?.querySelector<HTMLElement>('[aria-current]:not([aria-current="false"]), [aria-pressed="true"], [aria-checked="true"], [aria-selected="true"]');
    if (!row || !item) return;
    bringIntoView(row, item, placed.current);
    placed.current = true;
  }, [selected]);

  // The browser scrolls to a focused item only once enough of it is hidden, which can leave it under the fade.
  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget && event.target.matches(":focus-visible")) bringIntoView(event.currentTarget, event.target, true);
  };

  return (
    <div ref={strip} className={className ? `k-scroll ${className}` : "k-scroll"} role={label ? "group" : undefined} aria-label={label} onFocus={onFocus}>
      {children}
    </div>
  );
}

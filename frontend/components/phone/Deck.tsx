"use client";

import { Children, useEffect, useRef, type ReactNode } from "react";
import { FestivalLayer } from "../FestivalLayer";

/**
 * Cards beside each other, one to a swipe, with the next one's edge in sight. `onShow` says which card has come to the front, and
 * `startAt` is the one that stands there first.
 */
export function Deck({ label, startAt = 0, onShow, children }: { label: string; startAt?: number; onShow?: (index: number) => void; children: ReactNode }) {
  const deck = useRef<HTMLDivElement>(null);
  const front = useRef(0);
  useEffect(() => {
    const cards = deck.current?.children;
    const [first, start] = [cards?.[0], cards?.[startAt]];
    if (deck.current?.scrollLeft === 0 && first instanceof HTMLElement && start instanceof HTMLElement) deck.current.scrollLeft = start.offsetLeft - first.offsetLeft;
  }, [startAt]);
  const cards = Children.count(children);
  return (
    <div
      ref={deck}
      className="pa-deck"
      role="group"
      aria-label={label}
      onScroll={(event) => {
        const deck = event.currentTarget;
        const step = (deck.scrollWidth - deck.clientWidth) / Math.max(1, cards - 1);
        const index = step > 0 ? Math.round(deck.scrollLeft / step) : 0;
        if (index === front.current) return;
        front.current = index;
        onShow?.(index);
      }}
    >
      {children}
      <FestivalLayer />
    </div>
  );
}

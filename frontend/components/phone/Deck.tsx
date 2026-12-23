"use client";

import { Children, useRef, type ReactNode } from "react";
import { FestivalLayer } from "../FestivalLayer";

/** Cards beside each other, one to a swipe, with the next one's edge in sight. `onShow` says which card has come to the front. */
export function Deck({ label, onShow, children }: { label: string; onShow?: (index: number) => void; children: ReactNode }) {
  const front = useRef(0);
  const cards = Children.count(children);
  return (
    <div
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

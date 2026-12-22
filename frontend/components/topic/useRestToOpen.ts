"use client";

import { useEffect, useRef, type FocusEvent, type MouseEvent, type PointerEvent } from "react";
import { DURATION_MS } from "../../lib/motionTokens";

/** How long the pointer rests on a closed item before it opens, so crossing a list doesn't riffle every item. */
const HOVER_INTENT_MS = DURATION_MS.fast;

/**
 * One item of a list that keeps exactly one item open (the topic stack, a series track). Resting a mouse on the item,
 * keyboard focus or a first tap opens it; the press that opens it does not also follow its link. Spread `item` on the
 * item and `link` on the link inside it.
 */
export function useRestToOpen(open: boolean, onOpen: () => void) {
  const opening = useRef<number | undefined>(undefined);
  const pressedClosed = useRef(false);
  const cancel = () => window.clearTimeout(opening.current);
  useEffect(() => cancel, []);

  const openNow = () => {
    cancel();
    onOpen();
  };
  return {
    item: {
      onPointerMove: (event: PointerEvent) => {
        // Browsers replay a still pointer after a scroll; only a real move may open an item.
        if (open || event.pointerType !== "mouse" || (event.movementX === 0 && event.movementY === 0)) return;
        cancel();
        opening.current = window.setTimeout(onOpen, HOVER_INTENT_MS);
      },
      onPointerLeave: cancel,
    },
    link: {
      onPointerDown: () => {
        pressedClosed.current = !open;
      },
      onFocus: (event: FocusEvent<HTMLAnchorElement>) => {
        if (event.currentTarget.matches(":focus-visible")) openNow();
      },
      onClick: (event: MouseEvent) => {
        if (!pressedClosed.current || event.metaKey || event.ctrlKey) return;
        pressedClosed.current = false;
        event.preventDefault();
        openNow();
      },
    },
  };
}

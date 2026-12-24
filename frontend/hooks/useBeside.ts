"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { flushSync } from "react-dom";
import { followPage } from "../lib/pageFrame";
import { roomBetweenBars, type Room, type Size } from "../lib/placement";

/** What something floats beside: an element, a stretch of text, or a point that moves with an element (`pointIn`). */
export type Anchor = Element | Range | PointAnchor;
interface PointAnchor {
  within: Element;
  getBoundingClientRect(): DOMRect;
}

/** A place on the screen now that stays with `element` from here on: where in it the pointer was. */
export function pointIn(element: Element, x: number, y: number): PointAnchor {
  const start = element.getBoundingClientRect();
  const [dx, dy] = [x - start.left, y - start.top];
  return {
    within: element,
    getBoundingClientRect: () => {
      const now = element.getBoundingClientRect();
      return new DOMRect(now.left + dx, now.top + dy, 0, 0);
    },
  };
}

function elementOf(anchor: Anchor): Element | null {
  if (anchor instanceof Element) return anchor;
  if (!(anchor instanceof Range)) return anchor.within;
  const node = anchor.commonAncestorContainer;
  return node instanceof Element ? node : node.parentElement;
}

/** Whether the page's own scrolling moves it, as it does all but what is fixed to the window (a dialog, the docked assistant). */
function movesWithPage(anchor: Anchor): boolean {
  for (let element = elementOf(anchor); element; element = element.parentElement) {
    if (["fixed", "sticky"].includes(getComputedStyle(element).position)) return false;
  }
  return true;
}

/** Where its corner is, or null once it has left the page. */
function cornerOf(anchor: Anchor | null, inPage: boolean): { top: number; left: number } | null {
  const box = anchor && elementOf(anchor)?.isConnected ? anchor.getBoundingClientRect() : null;
  if (!box || (box.width === 0 && box.height === 0 && box.top === 0 && box.left === 0)) return null;
  return inPage ? { top: box.top + window.scrollY, left: box.left + window.scrollX } : { top: box.top, left: box.left };
}

type Beside<Place> = { place: Place; inPage: boolean; top: number; left: number };

interface BesideOptions<Place, A extends Anchor> {
  cardRef: RefObject<HTMLElement | null>;
  /** Read afresh on every move, for what is drawn again while the card is open; null while there is nothing to float beside. */
  anchor: () => A | null;
  /** Where the card opens, on the screen. */
  put: (anchor: A, card: Size, room: Room) => Place;
  /** What is shown: a new one is placed anew, and so is one whose size changes with it. Null while nothing is. */
  shown: unknown;
}

/**
 * Keeps a card beside what it belongs to. It opens where `put` says and from then on never moves against its anchor: beside
 * something in the page it is a part of the page too, so the browser scrolls the two together and no script has to catch up.
 * Anything else that moves the anchor (a table scrolled sideways, a block above that grows) takes the card along in the same frame.
 *
 * Spread `floating` on the card. For a menu hung off a button there is `useFloatingMenu`.
 */
export function useBeside<Place extends { top: number; left: number }, A extends Anchor>({ cardRef, anchor, put, shown }: BesideOptions<Place, A>) {
  const [at, setAt] = useState<Beside<Place> | null>(null);
  const latest = useRef({ anchor, put });
  useLayoutEffect(() => {
    latest.current = { anchor, put };
  });

  // Measured before the paint, so the card never shows at the wrong spot.
  const placeNow = useCallback((): Beside<Place> | null => {
    const card = cardRef.current;
    const beside = latest.current.anchor();
    if (!card || !beside) return null;
    const inPage = movesWithPage(beside);
    const place = latest.current.put(beside, { width: card.offsetWidth, height: card.offsetHeight }, roomBetweenBars(inPage));
    return { place, inPage, top: place.top + (inPage ? window.scrollY : 0), left: place.left + (inPage ? window.scrollX : 0) };
  }, [cardRef]);
  useLayoutEffect(() => setAt(shown === null ? null : placeNow()), [shown, placeNow]);

  const open = at !== null;
  const inPage = at?.inPage ?? false;
  useEffect(() => {
    if (!open) return;
    let corner = cornerOf(latest.current.anchor(), inPage);
    let width = window.innerWidth;
    return followPage(
      () => (window.innerWidth === width ? cornerOf(latest.current.anchor(), inPage) : null),
      (now) => {
        if (window.innerWidth !== width) {
          width = window.innerWidth;
          flushSync(() => setAt(placeNow()));
          corner = cornerOf(latest.current.anchor(), inPage);
          return;
        }
        if (!now || !corner) return;
        const [down, across] = [now.top - corner.top, now.left - corner.left];
        if (Math.abs(down) < 0.5 && Math.abs(across) < 0.5) return;
        corner = now;
        flushSync(() => setAt((was) => was && { ...was, top: was.top + down, left: was.left + across }));
      },
    );
    // `shown` starts the count again from where a new card opened.
  }, [open, inPage, shown, placeNow]);

  const style: CSSProperties = { top: at?.top ?? 0, left: at?.left ?? 0, visibility: at ? "visible" : "hidden" };
  return { place: at?.place ?? null, floating: { style, "data-in-page": at?.inPage ? "" : undefined } };
}

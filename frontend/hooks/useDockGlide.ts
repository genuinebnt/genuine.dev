"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { motionIsReduced } from "../lib/motion";
import { DURATION_MS, EASING } from "../lib/motionTokens";

type Span = { left: number; width: number };

const TIMING = { duration: DURATION_MS.base, easing: EASING.standard };

const spanOf = (item: HTMLElement): Span => ({ left: item.offsetLeft, width: item.offsetWidth });

/** How far a running glide has the item from its place in the layout. */
const glidedBy = (item: HTMLElement, bar: HTMLElement) => item.getBoundingClientRect().left - bar.getBoundingClientRect().left - item.offsetLeft;

/**
 * Moves the dock from one current area to the next. The new layout is in place at once; the items and the highlight
 * (the current item's `::before`) are drawn from where they were and travel to where they are by transform alone, and
 * the label fades in. A change halfway starts from wherever everything is at that moment. `areas` names the items the
 * dock holds, which change between the site and the admin.
 */
export function useDockGlide(dock: RefObject<HTMLElement | null>, current: string, areas: string) {
  const places = useRef(new Map<HTMLElement, Span>());
  const highlighted = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const bar = dock.current;
    if (!bar) return;
    const items = Array.from(bar.querySelectorAll<HTMLElement>("a"));
    const before = places.current;
    const from = highlighted.current;
    const to = items.find((item) => item.classList.contains("on")) ?? null;
    places.current = new Map(items.map((item) => [item, spanOf(item)]));
    highlighted.current = to;
    if (!from || !to || from === to || motionIsReduced()) return;

    const seenAt = (item: HTMLElement) => (before.get(item)?.left ?? item.offsetLeft) + glidedBy(item, bar);
    const starts = new Map(items.map((item) => [item, seenAt(item)]));
    // Dropped there by a drag, the highlight is already on the item and only has to open.
    const carrier = bar.dataset.landed ? to : from;
    const drawn = new DOMMatrix(carrier === to ? "none" : getComputedStyle(from, "::before").transform);
    const width = (before.get(carrier)?.width ?? 0) * drawn.a;
    if (!to.offsetWidth || !width) return;

    for (const item of items) {
      item.getAnimations({ subtree: true }).forEach((animation) => !(animation instanceof CSSTransition) && animation.cancel());
      const moved = (starts.get(item) ?? item.offsetLeft) - item.offsetLeft;
      if (moved) item.animate([{ transform: `translateX(${moved}px)` }, { transform: "none" }], TIMING);
    }
    const offset = (starts.get(carrier) ?? 0) + drawn.e - (starts.get(to) ?? 0);
    to.animate([{ transform: `translateX(${offset}px) scaleX(${width / to.offsetWidth})` }, { transform: "none" }], { ...TIMING, pseudoElement: "::before" });
    to.querySelector(".lbl")?.animate([{ opacity: 0 }, { opacity: 1 }], TIMING);
  }, [dock, current]);

  // Counts, fonts and the screen's width move the items too, without a glide; the next one starts from there.
  useEffect(() => {
    const bar = dock.current;
    if (!bar) return;
    const items = Array.from(bar.querySelectorAll<HTMLElement>("a"));
    const watch = new ResizeObserver(() => {
      places.current = new Map(items.map((item) => [item, spanOf(item)]));
    });
    for (const element of [bar, ...items]) watch.observe(element);
    return () => watch.disconnect();
  }, [dock, areas]);
}

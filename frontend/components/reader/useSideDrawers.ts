"use client";

import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { useLayer } from "../../hooks/useLayer";
import { useSideSwipe } from "../../hooks/useSideSwipe";
import { motionIsReduced } from "../../lib/motion";
import { DURATION_MS, EASING } from "../../lib/motionTokens";
import { findPanel, type Side } from "../../lib/panels";
import { useFocusTrap } from "../ui/useFocusTrap";
import { heldBetween, settleOn } from "../../lib/sideSwipe";

/** How far the page itself moves for the whole width of a panel: enough to say that the panel was beside it. */
const PAGE_SHARE = 0.28;
/** How much of the page the scrim covers behind an open panel. */
const SCRIM = 0.62;

const SIDES: Side[] = ["left", "right"];
const SIGN: Record<Side, 1 | -1> = { left: 1, right: -1 };

/** Puts a page's side panel in the top layer, off its edge of the screen, where a finger or a button can bring it in. */
function lift(panel: HTMLElement, side: Side) {
  if (panel.dataset.drawer) return;
  panel.dataset.drawer = side;
  panel.setAttribute("popover", "manual");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.tabIndex = -1;
  panel.showPopover();
}

function drop(panel: HTMLElement) {
  if (!panel.dataset.drawer) return;
  if (panel.matches(":popover-open")) panel.hidePopover();
  for (const name of ["popover", "role", "aria-modal", "tabindex", "data-drawer"]) panel.removeAttribute(name);
  panel.style.removeProperty("transform");
}

type Part = { element: HTMLElement; style: { transform: string } | { opacity: string; visibility: string } };

const pageOf = () => document.querySelector<HTMLElement>("main [data-panel-main]");

/** Every element that moves, with its transform or opacity for the page standing at `place`. */
function partsAt(place: number, scrim: HTMLElement | null): Part[] {
  const parts: Part[] = [];
  for (const side of SIDES) {
    const panel = findPanel(side);
    if (!panel?.dataset.drawer) continue;
    const hidden = panel.offsetWidth - Math.max(0, place * SIGN[side]);
    parts.push({ element: panel, style: { transform: `translateX(${-SIGN[side] * hidden}px)` } });
  }
  const page = pageOf();
  if (page) parts.push({ element: page, style: { transform: place === 0 ? "none" : `translateX(${place * PAGE_SHARE}px)` } });
  if (scrim) parts.push({ element: scrim, style: { opacity: String(SCRIM * Math.min(1, Math.abs(place) / Math.max(1, scrim.offsetWidth * 0.86))), visibility: place === 0 ? "hidden" : "visible" } });
  return parts;
}

/** Gives both panels back to the page's own layout. */
function dropAll() {
  for (const side of SIDES) {
    const panel = findPanel(side);
    if (panel) drop(panel);
  }
  pageOf()?.style.removeProperty("transform");
}

/**
 * The page's two side panels as pages beside it, one swipe away: the same panels a desktop shows as columns. The page's place is one
 * number, in px: 0 on the page, the panel's width once the left one is in, minus that for the right one.
 */
export function useSideDrawers(scrim: RefObject<HTMLDivElement | null>, onMove: () => void) {
  const [side, setSide] = useState<Side | null>(null);
  /** Where the page rests, and where it stands under the finger. */
  const rest = useRef(0);
  const at = useRef(0);
  /** Whether a finger is on the page, which then has no resting place yet. */
  const held = useRef(false);
  const opener = useRef<Element | null>(null);
  const open = useRef<HTMLElement | null>(null);

  const width = (which: Side) => {
    const panel = findPanel(which);
    if (!panel) return 0;
    lift(panel, which);
    return panel.offsetWidth;
  };

  const place = (to: number) => {
    at.current = to;
    for (const { element, style } of partsAt(to, scrim.current)) Object.assign(element.style, style);
  };

  const settle = (to: number) => {
    const from = partsAt(at.current, scrim.current);
    rest.current = to;
    place(to);
    const done = () => {
      if (!held.current && rest.current === 0 && to === 0) dropAll();
    };
    if (motionIsReduced()) return done();
    const goal = partsAt(to, scrim.current);
    const moves = from.map(({ element, style }, index) => element.animate([style, goal[index].style], { duration: DURATION_MS.slow, easing: EASING.standard }));
    void Promise.allSettled(moves.map((move) => move.finished)).then(done);
  };

  const go = (next: Side | null) => {
    onMove();
    if (next) {
      const wide = width(next);
      if (wide === 0) return;
      opener.current = document.activeElement;
      open.current = findPanel(next);
      settle(SIGN[next] * wide);
      open.current?.focus({ preventScroll: true });
    } else settle(0);
    setSide(next);
  };
  const close = () => {
    if (rest.current === 0) return;
    go(null);
    if (opener.current instanceof HTMLElement) opener.current.focus({ preventScroll: true });
  };

  useLayer(side !== null, close);
  useFocusTrap(open, side !== null);
  // What is left of the page beside a panel only brings the page back.
  useEffect(() => {
    const page = side === null ? null : pageOf();
    if (!page) return;
    page.inert = true;
    return () => {
      page.inert = false;
    };
  }, [side]);

  const drag = useRef({ stops: [0], from: 0, min: 0, max: 0 });
  useSideSwipe(() => scrim.current?.parentElement ?? null, true, {
    start: () => {
      held.current = true;
      // Caught in mid-slide, the page carries on from where it is drawn.
      const page = pageOf();
      if (page?.getAnimations().length) at.current = new DOMMatrixReadOnly(getComputedStyle(page).transform).m41 / PAGE_SHARE;
      const [left, right] = [width("left"), width("right")];
      for (const { element } of partsAt(at.current, scrim.current)) for (const move of element.getAnimations()) move.cancel();
      const resting = rest.current;
      drag.current = {
        stops: [...(right ? [-right] : []), 0, ...(left ? [left] : [])],
        from: at.current,
        // From an open panel the page only comes back; the other panel is another swipe.
        min: resting === 0 ? -right : Math.min(0, resting),
        max: resting === 0 ? left : Math.max(0, resting),
      };
      onMove();
    },
    move: (dx) => place(heldBetween(drag.current.from + dx, drag.current.min, drag.current.max, window.innerWidth)),
    end: (_dx, velocity) => {
      held.current = false;
      const to = settleOn(drag.current.stops, rest.current, at.current, velocity);
      if (to === rest.current) return settle(to);
      go(to === 0 ? null : to > 0 ? "left" : "right");
    },
  });

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    close();
  });
  // Turned on its side, the panel has another width.
  const onResize = useEffectEvent(() => {
    if (side) place((rest.current = SIGN[side] * width(side)));
  });
  useEffect(() => {
    if (side === null) return;
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
    };
  }, [side]);

  // Another page, or a window that became wide enough for the columns, takes the panels back.
  useEffect(() => dropAll, []);

  return { side, open: go, close };
}

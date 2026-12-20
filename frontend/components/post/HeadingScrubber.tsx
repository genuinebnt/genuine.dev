"use client";

import { useEffect, useRef, useState } from "react";
import type { Heading } from "../../lib/api";
import { fractionOf, headingAtFraction, HOLD_MS, MIN_HEADINGS } from "../../lib/headingScrub";
import { usePhone } from "../../lib/phone";

const MOVE_SLOP_PX = 8;
const THUMB_PX = 30;

type Scrub = { index: number; fraction: number };

/**
 * The heading scrubber (board 29, M261), on a phone, for a long post: hold the right edge, drag to see the heading
 * under the finger, lift to go there. A touch that moves before the hold is an ordinary scroll.
 */
export function HeadingScrubber({ headings }: { headings: Heading[] }) {
  const phone = usePhone();
  const edge = useRef<HTMLDivElement>(null);
  const [scrub, setScrub] = useState<Scrub | null>(null);

  useEffect(() => {
    const el = edge.current;
    if (!el || !phone) return;
    let timer = 0;
    let start: { x: number; y: number } | null = null;
    let active = false;
    let tops: number[] = [];
    let scrollMax = 0;
    let line = 0;
    let latest: Scrub | null = null;

    const measure = () => {
      tops = headings.map((h) => (document.getElementById(h.id)?.getBoundingClientRect().top ?? 0) + window.scrollY);
      scrollMax = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      line = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0) + 24;
    };
    const point = (touch: Touch): Scrub => {
      const box = el.getBoundingClientRect();
      const fraction = fractionOf(touch.clientY, box.top, box.height);
      return { index: headingAtFraction(fraction, tops, scrollMax, line), fraction };
    };
    const finish = () => {
      window.clearTimeout(timer);
      if (active && latest) {
        const target = document.getElementById(headings[latest.index]?.id ?? "");
        target?.scrollIntoView({ block: "start" });
        if (target) history.replaceState(null, "", `#${target.id}`);
      }
      active = false;
      start = null;
      latest = null;
      setScrub(null);
    };
    const onStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      start = { x: touch.clientX, y: touch.clientY };
      measure();
      timer = window.setTimeout(() => {
        active = true;
        latest = point(touch);
        setScrub(latest);
        navigator.vibrate?.(8);
      }, HOLD_MS);
    };
    const onMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (active) {
        e.preventDefault();
        latest = point(touch);
        setScrub(latest);
      } else if (start && Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > MOVE_SLOP_PX) {
        window.clearTimeout(timer);
        start = null;
      }
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", finish);
    el.addEventListener("touchcancel", finish);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", finish);
      el.removeEventListener("touchcancel", finish);
    };
  }, [phone, headings]);

  if (!phone || headings.length < MIN_HEADINGS) return null;
  return (
    <div ref={edge} className={`hs${scrub ? " on" : ""}`} aria-hidden="true">
      {scrub && (
        <>
          <i className="hs-rail" />
          <b className="hs-thumb" style={{ top: `calc(${scrub.fraction} * (100% - ${THUMB_PX}px))` }}>
            <span>§ {headings[scrub.index]?.text}</span>
          </b>
        </>
      )}
    </div>
  );
}

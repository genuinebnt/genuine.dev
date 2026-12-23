"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from "react";
import { useReadingBar } from "../../lib/phone";
import { PostCover } from "../cover/PostCover";

export type NextRead = {
  href: string;
  title: string;
  /** Why this one: the next part, the next page, or simply more to read. */
  kicker: string;
  detail: string;
  color: string;
  metadata?: Record<string, unknown>;
};

/** How far the page is pulled past its end before letting go opens the next article. */
const PULL_PX = 110;
/** The card comes up with the finger, by this much at most. */
const LIFT_PX = 34;

/**
 * What to read next, as the last thing on a phone's page (Refresh board 55): the whole card is the link, and pulling the page up past
 * its end opens it too. A larger screen has `NextUp` in its place.
 */
export function ReadNext({ next }: { next: NextRead }) {
  const phone = useReadingBar();
  const router = useRouter();
  const card = useRef<HTMLAnchorElement>(null);
  const [ready, setReady] = useState(false);
  const open = useEffectEvent(() => router.push(next.href));

  useEffect(() => {
    if (!phone) return;
    let from: number | null = null;
    let share = 0;
    const draw = (to: number) => {
      share = to;
      card.current?.style.setProperty("--pull", String(to));
      if (card.current) card.current.style.translate = to > 0 ? `0 ${-to * LIFT_PX}px` : "";
      setReady(to >= 1);
    };
    const onMove = (event: TouchEvent) => {
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3;
      if (!atEnd || event.touches.length !== 1 || document.querySelector(".rdr-scrim[data-on]")) {
        from = null;
        if (share > 0) draw(0);
        return;
      }
      const y = event.touches[0].clientY;
      from ??= y;
      draw(Math.min(1, Math.max(0, (from - y) / PULL_PX)));
    };
    const onEnd = () => {
      from = null;
      if (share >= 1) open();
      if (share > 0) draw(0);
    };
    const onCancel = () => {
      from = null;
      if (share > 0) draw(0);
    };
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onCancel);
    return () => {
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onCancel);
    };
  }, [phone]);

  return (
    <Link ref={card} className="rdr-next" href={next.href} style={{ "--c": next.color } as CSSProperties}>
      {next.metadata?.cover ? (
        <span className="cv" aria-hidden="true">
          <PostCover metadata={next.metadata} />
        </span>
      ) : null}
      <span className="in">
        <small>{next.kicker}</small>
        <b data-vt-title>{next.title}</b>
        <span>{next.detail}</span>
      </span>
      <span className="pull" aria-hidden="true">
        <svg viewBox="0 0 26 26">
          <circle cx="13" cy="13" r="10.5" />
          <circle cx="13" cy="13" r="10.5" pathLength="1" />
        </svg>
        {ready ? "Let go to open" : "Keep pulling up to open"}
      </span>
    </Link>
  );
}

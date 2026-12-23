"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { FestivalLayer } from "../FestivalLayer";
import { useSideSwipe } from "../../hooks/useSideSwipe";
import { motionIsReduced } from "../../lib/motion";
import { DURATION_MS, EASING } from "../../lib/motionTokens";
import type { PhoneTab } from "../../lib/navigation";
import { pageTitle } from "../../lib/pageTitle";
import { usePhone } from "../../lib/phone";
import { movePhonePages, showPhonePages } from "../../lib/phonePages";
import { heldBetween, settleOn } from "../../lib/sideSwipe";

export type PhonePage = PhoneTab & {
  /** The page's name in the browser's own list of tabs, where the tab's label alone would not say what it is. */
  title?: string;
  /** Exactly as tall as the room between the header and the bottom bar, to its edges, so it never scrolls. */
  fills?: boolean;
  body: ReactNode;
};

/**
 * An area's tabs as pages that lie beside each other on a phone (Refresh board 55): a finger drags the page aside and the next one
 * follows it, with the header's pill between the two tabs. The page in use is ordinary content of the document, so the window
 * scrolls it, and each page keeps its own place while another is read. `at` is the page the address asks for; moving on rewrites
 * the address without asking the server, which would send the pages that are already here.
 */
export function PhonePages({ pages, at: asked, color }: { pages: PhonePage[]; at: number; /** The area's colour, for its controls (`--s`). */ color: string }) {
  const phone = usePhone();
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(asked);
  /** A page further than one away, for as long as it takes to slide to it. */
  const [called, setCalled] = useState<number | null>(null);
  const [askedBefore, setAskedBefore] = useState(asked);
  if (asked !== askedBefore) {
    setAskedBefore(asked);
    setAt(asked);
  }

  /** How far down each page was left, by its address. */
  const left = useRef(new Map<string, number>());
  const place = useRef(0);
  const sliding = useRef<{ to: number; slide: Animation } | null>(null);

  // Turned on its side, a phone may be wide enough for the desktop's page. That one is of the address the server was asked for, so
  // after a move to another page the server is asked again.
  const router = useRouter();
  const moved = useRef(false);
  const href = pages[at].href;
  useEffect(() => {
    if (phone || !moved.current) return;
    moved.current = false;
    router.replace(href);
  }, [phone, href, router]);

  const pageAt = (index: number) => track.current?.querySelector<HTMLElement>(`:scope > [data-page="${index}"]`) ?? null;
  const width = () => root.current?.offsetWidth || window.innerWidth;

  /** Draws the pages at `x`, with only the one that comes in beside the one in use. */
  const draw = (x: number, held: boolean, next = at - Math.sign(x)) => {
    place.current = x;
    if (track.current) track.current.style.transform = x === 0 ? "" : `translateX(${x}px)`;
    movePhonePages(next === at ? at : at + (Math.abs(x) / width()) * (next - at), held);
  };

  /** Puts a page beside the one in use, scrolled to where it was left. */
  const bringBeside = (index: number) => {
    const page = pageAt(index);
    if (!page) return;
    page.style.transform = `translateY(${window.scrollY - (left.current.get(pages[index].href) ?? 0)}px)`;
    page.dataset.beside = "";
  };
  const putAway = () => {
    for (const page of track.current?.querySelectorAll<HTMLElement>(":scope > [data-beside]") ?? []) {
      page.style.transform = "";
      delete page.dataset.beside;
    }
  };

  const arrive = (index: number) => {
    putAway();
    if (index !== at) {
      left.current.set(pages[at].href, window.scrollY);
      flushSync(() => {
        setAt(index);
        setCalled(null);
      });
      window.scrollTo({ top: left.current.get(pages[index].href) ?? 0, behavior: "instant" });
      moved.current = true;
      window.history.replaceState(null, "", pages[index].href);
      // The blog's own name closes every title; it is kept from the one the server wrote.
      document.title = pageTitle(pages[index].title ?? pages[index].label, document.title.split(" · ").at(-1));
    } else setCalled(null);
    if (track.current) track.current.style.transform = "";
    place.current = 0;
    movePhonePages(index, false);
  };

  /** Ends a slide where it was going, at once. */
  const land = () => {
    const going = sliding.current;
    if (!going) return;
    sliding.current = null;
    arrive(going.to);
    going.slide.cancel();
  };

  const settle = (index: number) => {
    const from = place.current;
    const to = Math.sign(at - index) * width();
    movePhonePages(index, false);
    if (motionIsReduced() || !track.current || from === to) return arrive(index);
    // Held at its end until `land` has put the new page in its place, so no frame shows the old one again.
    const slide = track.current.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: DURATION_MS.slow, easing: EASING.standard, fill: "forwards" });
    const going = { to: index, slide };
    sliding.current = going;
    slide.finished.then(
      () => sliding.current === going && land(),
      () => undefined,
    );
  };

  const go = useEffectEvent((index: number) => {
    if (sliding.current || index < 0 || index >= pages.length) return;
    // The tab of the page in use brings back its beginning.
    if (index === at) return window.scrollTo({ top: 0, behavior: motionIsReduced() ? "instant" : "smooth" });
    flushSync(() => setCalled(index));
    bringBeside(index);
    settle(index);
  });

  const tabs = JSON.stringify(pages.map(({ label, href, count }) => ({ label, href, count })));
  useLayoutEffect(() => (phone ? showPhonePages({ tabs: JSON.parse(tabs) as PhoneTab[], at, go: (index) => go(index) }) : undefined), [phone, tabs, at]);

  const range = useRef({ min: 0, max: 0 });
  useSideSwipe(() => root.current, phone && pages.length > 1, {
    start: () => {
      // Caught in mid-slide, the pages are first where that slide was going.
      const here = sliding.current?.to ?? at;
      land();
      range.current = { min: here < pages.length - 1 ? -width() : 0, max: here > 0 ? width() : 0 };
      if (here > 0) bringBeside(here - 1);
      if (here < pages.length - 1) bringBeside(here + 1);
    },
    move: (dx) => draw(heldBetween(dx, range.current.min, range.current.max, width()), true),
    end: (_dx, velocity) => {
      const { min, max } = range.current;
      const stops = [...(min ? [min] : []), 0, ...(max ? [max] : [])];
      settle(at - Math.sign(settleOn(stops, 0, place.current, velocity)));
    },
  });

  useEffect(() => () => sliding.current?.slide.cancel(), []);

  return (
    <div className="php" ref={root} style={{ "--s": color } as CSSProperties}>
      <div className="php-track" ref={track}>
        {pages.map((page, index) => {
          const here = index === at;
          // The pages beside it are there before a finger asks for them; the server sends only the one in the address.
          if (!here && !(phone && (Math.abs(index - at) === 1 || index === called))) return null;
          return (
            <section key={page.href} className="php-page" data-page={index} data-here={here || undefined} data-fills={page.fills} data-side={here ? undefined : index < at ? "before" : "after"} inert={!here} aria-label={page.label}>
              {page.body}
              <FestivalLayer />
            </section>
          );
        })}
      </div>
    </div>
  );
}

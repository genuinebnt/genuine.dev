"use client";

import { copyWithToast } from "../../lib/copyCheck";
import { useEffect, useLayoutEffect, useRef } from "react";
import { PageLine } from "../ui/ProgressLine";
import RollingNumber from "../ui/RollingNumber";
import type { Heading } from "../../lib/api";
import { jumpToHeading } from "../../lib/jumpTo";
import { minutesLeft, sectionStates, stepSection } from "../../lib/postOutline";
import { isTyping } from "../../lib/shortcuts";
import { useCurrentSection, useScrollProgress } from "../../lib/useReadingPosition";

/** The marker is 18px tall (board 22), centred on the link it marks. */
const MARKER_H = 18;

function sectionUrl(id: string): string {
  return `${window.location.origin}${window.location.pathname}#${id}`;
}

/**
 * The contents rail: how far through the post the reader is, and the outline with the
 * sections they've read, the one they're in and the ones ahead. Also owns the section
 * keys: J and K move between sections, C copies a link to the current one.
 */
export function PostContents({
  headings,
  readingMin,
  progress: showProgress = true,
}: {
  headings: Heading[];
  readingMin: number;
  /** The bar with the percentage and minutes left; the Wiki board shows the outline alone. */
  progress?: boolean;
}) {
  const progress = useScrollProgress();
  const current = useCurrentSection(headings);

  /** The section J or K last went to. The page is still on its way there when the next press comes, so that one counts from it. */
  const goingTo = useRef<number | null>(null);
  useEffect(() => {
    const letGo = () => {
      goingTo.current = null;
    };
    const moves = ["wheel", "touchstart", "pointerdown"] as const;
    for (const move of moves) window.addEventListener(move, letGo, { passive: true });
    return () => {
      for (const move of moves) window.removeEventListener(move, letGo);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const plain = !(e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target));
      // Any other key may move the page (an arrow, Space, a jump from the palette).
      if (!plain || (key !== "j" && key !== "k")) goingTo.current = null;
      if (!plain) return;
      if (key === "j" || key === "k") {
        const next = stepSection(goingTo.current ?? current, key === "j" ? 1 : -1, headings.length);
        if (next === null) return;
        e.preventDefault();
        goingTo.current = next;
        jumpToHeading(headings[next].id);
      } else if (key === "c" && current >= 0) {
        e.preventDefault();
        void copyWithToast(sectionUrl(headings[current].id), "Link to this section copied");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, headings]);

  // The marker slides to the section in view (M113): its place is the link's, measured, so wrapped titles and levels fit.
  const toc = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = toc.current;
    const link = nav?.querySelectorAll("a")[current];
    if (!nav || !link) return;
    const place = () => {
      nav.style.setProperty("--mk-y", `${link.offsetTop + (link.offsetHeight - MARKER_H) / 2}px`);
      nav.dataset.marker = "on";
    };
    place();
    // Beside a phone's page the outline has no size until it is brought in; then it opens at the section being read.
    let shown = nav.offsetWidth > 0;
    const resized = new ResizeObserver(() => {
      const shows = nav.offsetWidth > 0;
      if (!shows) return void (shown = false);
      place();
      if (!shown) link.scrollIntoView({ block: "center", behavior: "instant" });
      shown = true;
    });
    resized.observe(nav);
    return () => resized.disconnect();
  }, [current, headings]);

  const states = sectionStates(headings.length, current);
  const percent = Math.round(progress);
  const left = minutesLeft(readingMin, progress);

  return (
    <>
      {showProgress && (
      <div className="rdbar">
        <div className="t">
          <span>On this page</span>
          <b>
            {percent}% ·{" "}
            {left === 0 ? (
              "Done"
            ) : (
              <>
                <RollingNumber value={left} countUp={false} /> min left
              </>
            )}
          </b>
        </div>
        <PageLine />
      </div>
      )}
      {headings.length > 0 && (
        <nav ref={toc} className="toc" aria-label="On this page">
          <i className="toc-mk" aria-hidden="true" />
          {headings.map((h, i) => (
            <a
              key={h.id}
              href={`#${h.id}`}
              className={[h.level === 3 && "l3", states[i] !== "ahead" && states[i]].filter(Boolean).join(" ")}
              aria-current={states[i] === "on" ? "location" : undefined}
            >
              {h.text}
            </a>
          ))}
        </nav>
      )}
    </>
  );
}

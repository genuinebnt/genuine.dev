"use client";

import { SmoothFill } from "../SmoothFill";
import { useEffect, useLayoutEffect, useRef } from "react";
import RollingNumber from "../ui/RollingNumber";
import type { Heading } from "../../lib/api";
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === "j" || key === "k") {
        const next = stepSection(current, key === "j" ? 1 : -1, headings.length);
        if (next === null) return;
        e.preventDefault();
        document.getElementById(headings[next].id)?.scrollIntoView({ behavior: "smooth", block: "start" });
        history.replaceState(null, "", `#${headings[next].id}`);
      } else if (key === "c" && current >= 0) {
        e.preventDefault();
        void navigator.clipboard.writeText(sectionUrl(headings[current].id));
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
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [current, headings]);

  const states = sectionStates(headings.length, current);
  const percent = Math.round(progress);

  return (
    <>
      {showProgress && (
      <div className="rdbar">
        <div className="t">
          <span>On this page</span>
          <b>
            {percent}% · <RollingNumber value={minutesLeft(readingMin, progress)} countUp={false} /> min left
          </b>
        </div>
        <i>
          <SmoothFill percent={progress} />
        </i>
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

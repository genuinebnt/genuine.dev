"use client";

import { useEffect, useState } from "react";
import type { Heading } from "../../lib/api";
import { currentSection, minutesLeft, sectionStates, stepSection } from "../../lib/postOutline";
import { pageProgress } from "../../lib/scrollProgress";
import { isTyping } from "../../lib/shortcuts";

/** How far below the header a heading counts as reached. */
const READING_LINE_OFFSET = 40;

function readingLine(): number {
  const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
  return nav + READING_LINE_OFFSET;
}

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
  const [progress, setProgress] = useState(0);
  const [current, setCurrent] = useState(-1);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setProgress(pageProgress());
        const tops = headings.map((h) => document.getElementById(h.id)?.getBoundingClientRect().top ?? Infinity);
        setCurrent(currentSection(tops, readingLine()));
      });
    };
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [headings]);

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

  const states = sectionStates(headings.length, current);
  const percent = Math.round(progress);

  return (
    <>
      {showProgress && (
      <div className="rdbar">
        <div className="t">
          <span>On this page</span>
          <b>
            {percent}% · {minutesLeft(readingMin, progress)} min left
          </b>
        </div>
        <i>
          <u style={{ width: `${progress}%` }} />
        </i>
      </div>
      )}
      {headings.length > 0 && (
        <nav className="toc" aria-label="On this page">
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

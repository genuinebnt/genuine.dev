"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, type MouseEvent } from "react";
import { useEdgeFade } from "../../hooks/useEdgeFade";
import type { Heading } from "../../lib/api";
import { jumpToHeading, leaveSheetFor } from "../../lib/jumpTo";
import { minutesLeft, sectionStates } from "../../lib/postOutline";
import { measureSectionWords, sectionMinutes } from "../../lib/sectionTimes";
import { FONT_SCALES, writeReadingPrefs, type ReadingPrefs } from "../../lib/siteExtras";
import { useCurrentSection, useScrollProgress } from "../../lib/useReadingPosition";
import { PartStrip } from "../series/PartStrip";

/** A post's place in its series, as the sheet and the stepper show it. */
export type SeriesPlace = { name: string; href: string; position: number; total: number };

/** A tool in the phone's contents sheet: it stands in for a button of the reading pill, which a phone does not draw. */
export type SheetTool = { id: string; label: string; name: string; icon: string } & ({ run: () => void } | { /** A file to download. */ file: string });

const DEFAULT_SCALE = FONT_SCALES.indexOf("default");
/** The section is measured a frame or two after the sheet opens; later scrolling behind it must never move the focus. */
const FIRST_MEASURE_MS = 300;

function stepFontScale(delta: -1 | 1, from: number) {
  const next = Math.min(FONT_SCALES.length - 1, Math.max(0, from + delta));
  writeReadingPrefs({ fontScale: FONT_SCALES[next] });
}

/** What the sheet's header says beside "Contents": the time left, or how many sections there are when the time is not known. */
export function ContentsLeft({ headings, readingMin }: { headings: Heading[]; readingMin?: number }) {
  const progress = useScrollProgress();
  return <span className="cap">{readingMin ? `${minutesLeft(readingMin, progress)} min left` : `${headings.length} ${headings.length === 1 ? "section" : "sections"}`}</span>;
}

/**
 * What the contents sheet holds (Refresh board 5): the outline as one line of dots, filled for the sections read, with the reader's own
 * section marked and in view; then text size and zen, and on a phone the pill's tools. It stands in for the contents rail where that
 * rail doesn't fit.
 */
export function ContentsOutline({
  headings,
  prefs,
  readingMin,
  series,
  tools,
  onClose,
}: {
  headings: Heading[];
  prefs: ReadingPrefs;
  readingMin?: number;
  series?: SeriesPlace | null;
  tools: SheetTool[];
  onClose: () => void;
}) {
  const current = useCurrentSection(headings);
  const states = sectionStates(headings.length, current);
  const outline = useRef<HTMLElement>(null);
  const openedAt = useRef(0);
  useEdgeFade(outline, "y");
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);
  useEffect(() => {
    const list = outline.current;
    if (!list || performance.now() - openedAt.current > FIRST_MEASURE_MS) return;
    const row = list.querySelector<HTMLElement>("a[aria-current]") ?? list.querySelector<HTMLElement>("a");
    row?.focus({ preventScroll: true });
    // A long outline opens with the reader's own section in view.
    if (row) list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
  }, [current]);
  // Measured when the sheet opens, from the words each section has in the page.
  const minutes = useMemo(() => sectionMinutes(measureSectionWords(headings), readingMin ?? 0), [headings, readingMin]);
  const scale = FONT_SCALES.indexOf(prefs.fontScale);
  const sizes = [
    { label: "A−", on: scale < DEFAULT_SCALE, pick: () => stepFontScale(-1, scale), name: "Smaller text" },
    { label: "A", on: scale === DEFAULT_SCALE, pick: () => writeReadingPrefs({ fontScale: "default" }), name: "Default text size" },
    { label: "A+", on: scale > DEFAULT_SCALE, pick: () => stepFontScale(1, scale), name: "Larger text" },
  ];

  const goTo = (event: MouseEvent, id: string) => {
    // A new tab or window is the browser's to open.
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    leaveSheetFor(() => jumpToHeading(id));
  };

  return (
    <>
      {series && (
        <Link className="rdl-series" href={series.href}>
          <b>{series.name}</b>
          <span className="rdl-series-at">
            Part {series.position} of {series.total}
          </span>
          <PartStrip current={series.position} total={series.total} />
        </Link>
      )}
      {headings.length > 0 && (
        <nav ref={outline} className="rdl-toc" aria-label="Sections">
          {headings.map((h, i) => (
            <a
              key={h.id}
              href={`#${h.id}`}
              className={[h.level === 3 && "l3", states[i] !== "ahead" && states[i]].filter(Boolean).join(" ") || undefined}
              aria-current={states[i] === "on" ? "location" : undefined}
              onClick={(event) => goTo(event, h.id)}
            >
              <span>
                {h.text}
                {states[i] === "read" && <span className="sr-vh">, read</span>}
              </span>
              {readingMin ? <small>{minutes[i] ?? 1} min</small> : null}
            </a>
          ))}
        </nav>
      )}
      <div className="k-seg rdl-sheet-seg" role="group" aria-label="Text size and focus">
        {sizes.map((size) => (
          <button key={size.label} type="button" className={size.on ? "on" : ""} aria-pressed={size.on} aria-label={size.name} onClick={size.pick}>
            {size.label}
          </button>
        ))}
        <button
          type="button"
          className={prefs.focusMode ? "on" : ""}
          aria-pressed={prefs.focusMode}
          onClick={() => {
            writeReadingPrefs({ focusMode: !prefs.focusMode });
            onClose();
          }}
        >
          Focus
        </button>
      </div>
      <div className="rdl-tools" role="group" aria-label="Reading tools">
        {tools.map((tool) => {
          const face = (
            <>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={tool.icon} />
              </svg>
              <span>{tool.label}</span>
            </>
          );
          return "file" in tool ? (
            <a key={tool.id} href={tool.file} download aria-label={tool.name}>
              {face}
            </a>
          ) : (
            <button key={tool.id} type="button" aria-label={tool.name} onClick={() => tool.run()}>
              {face}
            </button>
          );
        })}
      </div>
    </>
  );
}

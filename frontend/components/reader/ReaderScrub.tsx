"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { PageLine } from "../ui/ProgressLine";
import type { Heading } from "../../lib/api";
import { scrubSections, sectionAt, type ScrubSection } from "../../lib/readerSections";
import { scrollPlaceAt, shareAt } from "../../lib/scrollProgress";
import { usePageFrame } from "../../lib/useReadingPosition";

/** A heading counts as reached a little below the top of the screen, where its section starts to be read. */
const HEADING_LINE_PX = 72;

const sameSections = (a: ScrubSection[], b: ScrubSection[]) => a.length === b.length && a.every((section, at) => Math.abs(section.from - b[at].from) < 0.002);

/**
 * The article as the site's progress line, cut where a section begins (Refresh board 55). A finger drags it to move
 * through the article; the arrow keys go from section to section.
 */
export function ReaderScrub({
  headings,
  leftAt,
  onScrubStart,
  onScrubEnd,
}: {
  headings: Heading[];
  /** What is left to read with `share` (0–1) of the article behind the reader, in words. */
  leftAt: (share: number) => string;
  onScrubStart: () => void;
  /** `from` is where the page was before the drag. */
  onScrubEnd: (from: number) => void;
}) {
  const [sections, setSections] = useState<ScrubSection[]>([]);
  const [share, setShare] = useState(0);
  const [dragging, setDragging] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const from = useRef(0);

  usePageFrame(() => {
    const tops = headings.map((heading) => ({ heading, top: document.getElementById(heading.id)?.getBoundingClientRect().top }));
    return scrubSections(tops.flatMap(({ heading, top }) => (top === undefined ? [] : [{ name: heading.text, level: heading.level, at: shareAt(top, HEADING_LINE_PX) }])));
  }, (next, { percent }) => {
    setSections((was) => (sameSections(was, next) ? was : next));
    const read = percent / 100;
    track.current?.style.setProperty("--read", String(read));
    setShare(Math.round(read * 200) / 200);
  }, headings);

  const goTo = (to: number) => {
    const place = scrollPlaceAt(to);
    if (place !== null) window.scrollTo({ top: place, behavior: "instant" });
  };
  const follow = (event: PointerEvent) => {
    const box = track.current?.getBoundingClientRect();
    if (box) goTo(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)));
  };
  const release = () => {
    if (!dragging) return;
    setDragging(false);
    onScrubEnd(from.current);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const now = sectionAt(sections, share);
    const to = event.key === "ArrowRight" ? (sections[now + 1]?.from ?? 1) : event.key === "ArrowLeft" ? (sections[share - (sections[now]?.from ?? 0) > 0.01 ? now : now - 1]?.from ?? 0) : event.key === "Home" ? 0 : event.key === "End" ? 1 : null;
    if (to === null) return;
    event.preventDefault();
    const before = window.scrollY;
    onScrubStart();
    goTo(to);
    onScrubEnd(before);
  };

  const now = sectionAt(sections, share);
  const name = sections[now]?.name ?? "Introduction";
  return (
    <div className="rdr-mid" data-dragging={dragging || undefined}>
      <div className="rdr-lab" aria-hidden="true">
        <b>{name}</b>
        <span>{leftAt(share)}</span>
      </div>
      <div
        className="rdr-scrub"
        role="slider"
        tabIndex={0}
        aria-label="Place in the article"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        aria-valuetext={`${name}, ${leftAt(share)}`}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          from.current = window.scrollY;
          setDragging(true);
          onScrubStart();
          follow(event);
        }}
        onPointerMove={(event) => dragging && follow(event)}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <div ref={track} className="rdr-track">
          {sections[now] && <i className="on" style={{ "--from": sections[now].from, "--to": sections[now].to } as CSSProperties} />}
          <PageLine held />
          {sections.slice(1).map(({ from: at }) => (
            <i key={at} className="cut" style={{ "--from": at } as CSSProperties} />
          ))}
          <b className="rdr-knob" />
        </div>
      </div>
    </div>
  );
}

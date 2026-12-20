"use client";

import { useRef, type KeyboardEvent, type PointerEvent } from "react";

/**
 * The History scrubber (Refresh30 M308): a track with one stop per version, oldest on the left and
 * "Now" on the right. Dragging it, or the arrow keys, picks the version shown below it. A custom
 * slider rather than a native one, as everywhere in the editor.
 */
/** The knob's radius: the track starts and ends this far in, so the knob never leaves the panel. */
const KNOB_RADIUS_PX = 7;

export function VersionScrubber({ stops, index, onChange, label }: { stops: number; index: number; onChange: (index: number) => void; label: (index: number) => string }) {
  const track = useRef<HTMLDivElement>(null);
  if (stops < 2) return null;
  const last = stops - 1;

  const at = (clientX: number) => {
    const box = track.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const fraction = Math.min(1, Math.max(0, (clientX - box.left - KNOB_RADIUS_PX) / (box.width - 2 * KNOB_RADIUS_PX)));
    const next = Math.round(fraction * last);
    if (next !== index) onChange(next);
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    at(event.clientX);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) at(event.clientX);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1 : event.key === "ArrowRight" || event.key === "ArrowUp" ? 1 : 0;
    const jump = event.key === "Home" ? 0 : event.key === "End" ? last : null;
    if (!step && jump === null) return;
    event.preventDefault();
    onChange(jump ?? Math.min(last, Math.max(0, index + step)));
  };

  return (
    <div
      ref={track}
      className="ed-scrub"
      data-tile="editor-history-scrubber"
      role="slider"
      tabIndex={0}
      aria-label="Version"
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={index}
      aria-valuetext={label(index)}
      data-tip={label(index)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
    >
      <span className="rail" />
      <i style={{ insetInlineStart: `calc((100% - ${2 * KNOB_RADIUS_PX}px) * ${index / last})` }} />
    </div>
  );
}

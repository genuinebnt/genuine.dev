"use client";

import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { percentOf, valueAtPointer, valueForKey } from "@/lib/slider";

/**
 * The kit's stepped slider (`.k-rng`): the board's track, fill and thumb, drawn here rather than by the
 * browser. A drag or a tap on the track picks the nearest step, and the arrow, Page and Home/End keys step it.
 * `valueText` is what a screen reader hears instead of the bare number.
 */
export function Slider({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
  valueText,
}: {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  label: string;
  valueText?: string;
}) {
  const track = useRef<HTMLSpanElement>(null);
  const dragging = useRef(false);

  function pick(clientX: number) {
    const box = track.current?.getBoundingClientRect();
    if (!box) return;
    const next = valueAtPointer(clientX, box.left, box.width, min, max, step);
    if (next !== value) onChange(next);
  }

  function onPointerDown(e: PointerEvent<HTMLSpanElement>) {
    if (e.button !== 0) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    pick(e.clientX);
  }

  function onKeyDown(e: KeyboardEvent<HTMLSpanElement>) {
    const next = valueForKey(e.key, value, min, max, step);
    if (next === null) return;
    e.preventDefault();
    if (next !== value) onChange(next);
  }

  return (
    <span
      ref={track}
      className="k-rng"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      style={{ "--v": `${percentOf(value, min, max)}%` } as CSSProperties}
      onPointerDown={onPointerDown}
      onPointerMove={(e) => dragging.current && pick(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      onKeyDown={onKeyDown}
    >
      <i />
      <u />
      <b />
    </span>
  );
}

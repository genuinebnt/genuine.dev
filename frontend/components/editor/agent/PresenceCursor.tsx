"use client";

import { forwardRef, useImperativeHandle, useRef } from "react";
import { EASING } from "../../../lib/motionTokens";
import { motionScale } from "../../../lib/motion";

/** The board's glide between targets. */
const GLIDE_MS = 320;

export type CursorHandle = { moveTo: (element: HTMLElement) => void; hide: () => void };

/** The assistant's pointer: it glides from where it last was to the next target. Drawn only; it cannot be pressed. */
export const PresenceCursor = forwardRef<CursorHandle>(function PresenceCursor(_, ref) {
  const box = useRef<HTMLDivElement>(null);
  const at = useRef<{ x: number; y: number } | null>(null);
  useImperativeHandle(ref, () => ({
    moveTo(element) {
      const cursor = box.current;
      if (!cursor) return;
      const target = element.getBoundingClientRect();
      // Near the target's end, so it does not cover the words it points at.
      const next = { x: target.left + Math.min(target.width * 0.7, target.width - 8), y: target.top + Math.min(target.height / 2, 28) };
      const from = at.current ?? { x: next.x - 120, y: next.y - 80 };
      at.current = next;
      cursor.dataset.on = "";
      cursor.style.transform = `translate(${next.x}px, ${next.y}px)`;
      cursor.animate?.([{ transform: `translate(${from.x}px, ${from.y}px)` }, { transform: `translate(${next.x}px, ${next.y}px)` }], { duration: GLIDE_MS * motionScale(), easing: EASING.standard });
    },
    hide() {
      if (box.current) delete box.current.dataset.on;
    },
  }));
  return (
    <div ref={box} className="pr-cur" aria-hidden="true">
      <svg viewBox="0 0 18 18" fill="currentColor">
        <path d="M2 1.5 15.5 8 9 9.6 6.6 16z" />
      </svg>
      <span>assistant</span>
    </div>
  );
});

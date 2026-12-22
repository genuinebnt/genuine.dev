"use client";

import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { releaseVelocity, withSample, type DragSample } from "../../../../lib/flick";
import { motionIsReduced } from "../../../../lib/motion";
import { monthStep, type MonthStep } from "../../../../lib/monthSwipe";
import { DURATION_MS, EASING } from "../../../../lib/motionTokens";
import { swipeAxis } from "../../../../lib/rowSwipe";

type Drag = { pointer: number; x: number; y: number; moving: boolean; samples: DragSample[] };

/**
 * The month under a finger (board 32, M336): it follows the drag with the months beside it, and settles on the one it was let go on.
 * A finger that comes back while it settles takes it from where it is. Under Reduce motion nothing slides: the drag only turns the month.
 */
export default function MonthSwipe({ shown, onStep, beside, children }: {
  /** Names the month in the middle; the track goes back to its place when this changes. */
  shown: string;
  onStep: (months: -1 | 1) => void;
  /** The month before (-1) or after (1), drawn only while a finger moves them. */
  beside: (months: -1 | 1) => ReactNode;
  children: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const settling = useRef<{ animation: Animation; step: MonthStep } | null>(null);
  const [sliding, setSliding] = useState(false);

  // The new month is in the middle now, so the track that had moved to it stands still again, in the same frame.
  useLayoutEffect(() => {
    settling.current?.animation.cancel();
    settling.current = null;
    if (!drag.current) track.current?.style.removeProperty("transform");
  }, [shown]);

  const place = (x: number) => {
    if (track.current) track.current.style.transform = `translateX(${x}px)`;
  };

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    const element = track.current;
    if (event.pointerType === "mouse" || !event.isPrimary || !element) return;
    const start = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moving: false, samples: [] };
    const caught = settling.current;
    drag.current = start;
    if (!caught) return;
    const at = new DOMMatrixReadOnly(getComputedStyle(element).transform).m41;
    const { step } = caught;
    caught.animation.cancel();
    settling.current = null;
    if (step !== 0) flushSync(() => onStep(step));
    const from = at + step * element.offsetWidth;
    drag.current = { ...start, x: event.clientX - from, moving: true };
    event.currentTarget.setPointerCapture(event.pointerId);
    place(from);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const from = drag.current;
    if (!from || from.pointer !== event.pointerId) return;
    const dx = event.clientX - from.x;
    if (!from.moving) {
      const axis = swipeAxis(dx, event.clientY - from.y);
      if (axis === "page") drag.current = null;
      if (axis !== "sideways") return;
      from.moving = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      if (!motionIsReduced()) setSliding(true);
    }
    from.samples = withSample(from.samples, { px: event.clientX, at: event.timeStamp });
    if (!motionIsReduced()) place(dx);
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const from = drag.current;
    const element = track.current;
    if (!from || from.pointer !== event.pointerId || !element) return;
    drag.current = null;
    if (!from.moving) return;
    const dx = event.clientX - from.x;
    const width = element.offsetWidth;
    const step = event.type === "pointerup" ? monthStep(dx, width, releaseVelocity(from.samples, event.timeStamp)) : 0;
    if (motionIsReduced()) {
      if (step !== 0) onStep(step);
      return;
    }
    const animation = element.animate([{ transform: `translateX(${dx}px)` }, { transform: `translateX(${-step * width}px)` }], { duration: DURATION_MS.slow, easing: EASING.standard, fill: "forwards" });
    settling.current = { animation, step };
    animation.onfinish = () => {
      if (step !== 0) return onStep(step);
      settling.current = null;
      animation.cancel();
      element.style.removeProperty("transform");
    };
  }

  return (
    <div className="c-swipe" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
      <div ref={track} className="c-track">
        {children}
        {sliding && (
          <>
            <div className="c-beside before" aria-hidden="true" inert>
              {beside(-1)}
            </div>
            <div className="c-beside after" aria-hidden="true" inert>
              {beside(1)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

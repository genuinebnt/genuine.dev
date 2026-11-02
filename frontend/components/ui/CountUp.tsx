"use client";

import { useEffect, useRef, useState } from "react";
import { countUpValue, motionIsReduced } from "../../lib/motion";

const DURATION_MS = 900;

/** A number that counts up to `value` the first time it appears and eases to any later value; under reduced motion it just shows it. */
export default function CountUp({ value, format = String }: { value: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  const first = useRef(true);
  useEffect(() => {
    if (motionIsReduced()) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = first.current ? 0 : from.current;
    first.current = false;
    const startedAt = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const elapsed = now - startedAt;
      setShown(countUpValue(start, value, elapsed, DURATION_MS));
      if (elapsed < DURATION_MS) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{format(shown)}</>;
}

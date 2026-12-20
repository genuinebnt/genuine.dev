"use client";

import { useEffect, useRef, useState } from "react";
import CountUp from "./CountUp";
import { riseText } from "../../lib/admin/liveMotion";

/**
 * A figure that rolls when it changes (M238: live Analytics; M113: the minutes left in the contents rail). The first time it appears it counts up; after that, every new value
 * rolls in from below as the old one leaves above, and a rise shows a brief "+3" beside it. Under Reduce motion the
 * stylesheet turns the roll and the "+3" off, so it is just the number.
 */
export default function RollingNumber({
  value,
  format = String,
  countUp = true,
}: {
  value: number;
  format?: (n: number) => string;
  /** Count up from zero the first time it appears; off for a figure that should simply be there. */
  countUp?: boolean;
}) {
  const [step, setStep] = useState<{ from: number; to: number; id: number } | null>(null);
  const last = useRef(value);
  const counter = useRef(0);
  useEffect(() => {
    if (value === last.current) return;
    setStep({ from: last.current, to: value, id: counter.current++ });
    last.current = value;
  }, [value]);

  if (step === null) return countUp ? <CountUp value={value} format={format} /> : <>{format(value)}</>;
  const plus = riseText(step.from, step.to);
  return (
    <>
      <span className="ax-roll" aria-label={format(value)}>
        <span key={step.id} className="ax-roll-step" aria-hidden="true">
          <span>{format(step.from)}</span>
          <span>{format(step.to)}</span>
        </span>
      </span>
      {plus && (
        <span key={`plus-${step.id}`} className="ax-plus" aria-hidden="true">
          {plus}
        </span>
      )}
    </>
  );
}

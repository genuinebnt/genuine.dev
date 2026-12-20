"use client";

import { useEffect, useRef, useState } from "react";
import CountUp from "../../ui/CountUp";
import { riseText } from "../../../lib/admin/liveMotion";

/**
 * A figure for the live Analytics views (M238). The first time it appears it counts up; after that, every new value
 * rolls in from below as the old one leaves above, and a rise shows a brief "+3" beside it. Under Reduce motion the
 * stylesheet turns the roll and the "+3" off, so it is just the number.
 */
export default function RollingNumber({ value, format = String }: { value: number; format?: (n: number) => string }) {
  const [step, setStep] = useState<{ from: number; to: number; id: number } | null>(null);
  const last = useRef(value);
  const counter = useRef(0);
  useEffect(() => {
    if (value === last.current) return;
    setStep({ from: last.current, to: value, id: counter.current++ });
    last.current = value;
  }, [value]);

  if (step === null) return <CountUp value={value} format={format} />;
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

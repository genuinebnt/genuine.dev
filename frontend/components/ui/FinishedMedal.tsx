"use client";

import { useRef } from "react";
import { useLoopPause } from "./useLoopPause";

/**
 * The finished medal (ReaderPlus board `.done .medal`): a ring in the accent wheel with the reader's count inside,
 * where "n/n" and a drawn tick take turns for as long as it is on screen. It is drawn by `FinishedCard`.
 * Under Reduce motion the ring and the count stand still and the tick stays up, so the finished state is still the first thing read.
 */
export function FinishedMedal({ count }: { count: number }) {
  const medal = useRef<HTMLSpanElement>(null);
  useLoopPause(medal);
  return (
    <span className="fmed" ref={medal} role="img" aria-label={`${count} of ${count} read`}>
      <b aria-hidden="true">
        <span className="fmed-n">
          {count}/{count}
        </span>
        <svg className="fmed-tick" viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 12.5l4 4 8-9" pathLength={1} />
        </svg>
      </b>
    </span>
  );
}

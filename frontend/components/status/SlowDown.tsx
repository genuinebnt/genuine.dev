"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StatusFrame } from "./StatusFrame";
import { pageTitle } from "@/lib/pageTitle";
import { twoDigits } from "../../lib/dates";


/** The 429 page (docs/redesign Errors board): counts down to when the paused action may be tried again. */
export function SlowDown({ retryAfter }: { retryAfter: number }) {
  const router = useRouter();
  const [left, setLeft] = useState(retryAfter);

  useEffect(() => {
    document.title = pageTitle("Slow down");
    const tick = setInterval(() => setLeft((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(tick);
  }, []);

  return (
    <StatusFrame
      fault="busy"
      tone="var(--fnc)"
      live
      eyebrow="Slow down"
      title="Too many requests from your network."
      lede="Try again in a moment. Reading still works; only this action is paused."
      code="429"
      codeCaption="rate limited"
      actions={
        <>
          <button type="button" className="k-btn" disabled={left > 0} onClick={() => router.back()}>
            {left > 0 ? `Retry in ${left} s` : "Try again"}
          </button>
          <Link href="/" className="k-btn ghost">
            Home
          </Link>
        </>
      }
    >
      <div className="st-cd" role="timer" aria-label={`Retry in ${left} seconds`}>
        <span>
          {twoDigits(Math.floor(left / 60))}
          <small>MIN</small>
        </span>
        <span>
          {twoDigits(left % 60)}
          <small>SEC</small>
        </span>
      </div>
    </StatusFrame>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { claimMoment, releaseMoment } from "../../lib/oneMoment";
import { finishSeen, markFinishSeen, nextFinishPhase, type FinishPhase } from "../../lib/finishMoment";
import { READ_PERCENT, useReadHistory } from "../../lib/readHistory";
import StatusLabel from "../ui/StatusLabel";

const MOMENT = "post-finish";
const RING_LENGTH = 88;
const CHECK_LENGTH = 20;
/** The ring (560), the words (to 880), 300 more, then the next step's slide (280): matches `html[data-finish]` in _post.scss. */
const MOMENT_MS = 1480;

/**
 * "Finished · 9 min" with the READ label, at the end of a post (M72, board 14). When the reader has read to
 * the end, a ring closes in the topic colour, a check draws inside it, the words fade up, and 300 ms later the
 * next step under the end bar slides up (`html[data-finish="playing"]` drives that, so the next-step markup stays
 * where it is). It plays once per post per device; after that, and for a post read earlier, only the finished
 * state shows. Under Reduce motion every part appears at once.
 */
export function FinishMoment({ slug, minutes }: { slug: string; minutes: number }) {
  const history = useReadHistory();
  const finished = (history[slug]?.percent ?? 0) >= READ_PERCENT;
  const [phase, setPhase] = useState<FinishPhase>("hidden");
  const [inView, setInView] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = anchor.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "0px 0px -20% 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (phase !== "hidden") return;
    const next = nextFinishPhase(phase, { finished, inView, seen: finishSeen(slug), mayPlay: claimMoment(MOMENT) });
    if (next === "playing") markFinishSeen(slug);
    else releaseMoment(MOMENT);
    if (next !== "hidden") setPhase(next);
  }, [phase, finished, inView, slug]);

  useEffect(() => {
    if (phase !== "playing") return;
    const root = document.documentElement;
    root.dataset.finish = "playing";
    // A post with no next step has nothing that fires an animationend, so the clock ends the moment.
    const scale = Number.parseFloat(getComputedStyle(root).getPropertyValue("--motion-scale")) || 1;
    const timer = window.setTimeout(() => setPhase("done"), MOMENT_MS * scale);
    return () => {
      window.clearTimeout(timer);
      delete root.dataset.finish;
      releaseMoment(MOMENT);
    };
  }, [phase]);

  return (
    <div className="fm" data-phase={phase} ref={anchor} role={phase === "hidden" ? undefined : "status"} aria-hidden={phase === "hidden"}>
      <svg width="34" height="34" viewBox="0 0 34 34" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="17" cy="17" r="14" className="fm-track" />
        <circle cx="17" cy="17" r="14" className="fm-ring" strokeDasharray={RING_LENGTH} />
        <path d="M11 17.5l4 4 8-8" className="fm-check" strokeDasharray={CHECK_LENGTH} />
      </svg>
      <span className="fm-t">
        Finished · {minutes} min
        <StatusLabel kind="read" />
      </span>
    </div>
  );
}

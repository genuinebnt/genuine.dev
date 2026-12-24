"use client";

import { useEffect, useRef, useState } from "react";
import { claimMoment, releaseMoment } from "../../lib/oneMoment";
import { finishSeen, markFinishSeen, nextFinishPhase, type FinishPhase } from "../../lib/finishMoment";
import { readSentence } from "../../lib/readingPace";
import { READ_PERCENT, useReadHistory } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";
import { minutesTaken } from "../../lib/useReadingPace";
import { endsFinishedSeries } from "../../lib/seriesView";
import { SeriesDone } from "../series/SeriesDone";
import { FinishedCard } from "../ui/FinishedCard";

const MOMENT = "post-finish";
/** The medal (560), the words (to 880), 300 more, then the next step's slide (280): matches `html[data-finish]` in _post.scss. */
const MOMENT_MS = 1480;

/**
 * The finished card at the end of a post (M72, board 14): the post's own, or the series' on the last part of a
 * series read in full. When the reader has read to the end, the medal rises in, the words fade up, and 300 ms later
 * the next step under the end bar slides up (`html[data-finish="playing"]` drives that, so the next-step markup stays
 * where it is). It plays once per post per device; after that, and for a post read earlier, only the finished
 * state shows. Under Reduce motion every part appears at once.
 */
export function FinishMoment({
  slug,
  title,
  minutes,
  series,
  seriesList,
}: {
  slug: string;
  title: string;
  minutes: number;
  series: SeriesRecord | null;
  seriesList: SeriesRecord[];
}) {
  const history = useReadHistory();
  const finished = (history[slug]?.percent ?? 0) >= READ_PERCENT;
  const [phase, setPhase] = useState<FinishPhase>("hidden");
  const [inView, setInView] = useState(false);
  const [took, setTook] = useState<number | null>(null);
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
    if (next === "hidden") return;
    setTook(minutesTaken(slug, minutes));
    setPhase(next);
  }, [phase, finished, inView, slug, minutes]);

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

  const endsSeries = series !== null && endsFinishedSeries(series, slug, (partSlug) => history[partSlug]?.percent ?? 0);

  return (
    <div className="fm" data-phase={phase} ref={anchor} role={phase === "hidden" ? undefined : "status"} aria-hidden={phase === "hidden"}>
      {endsSeries ? (
        <SeriesDone series={series} list={seriesList} />
      ) : (
        <FinishedCard count={1} name={title} line={readSentence(minutes, took)} />
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import { READ_PERCENT, useReadHistory } from "../../lib/readHistory";

/** The series' thin strip: one mark per part, those before `current` done. The words beside it say the same, so it is hidden from them. */
export function PartStrip({ current, total, className, ref }: { current: number; total: number; className?: string; ref?: Ref<HTMLSpanElement> }) {
  return (
    <span ref={ref} className={className ? `k-parts ${className}` : "k-parts"} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i + 1 < current ? "d" : i + 1 === current ? "c" : undefined} />
      ))}
    </span>
  );
}

/** The strip on the next part's card: the part just read fills in once, when the reader has finished it and the strip is on screen. */
export function FinishedPartStrip({ slug, current, total }: { slug: string; current: number; total: number }) {
  const finished = (useReadHistory()[slug]?.percent ?? 0) >= READ_PERCENT;
  const [seen, setSeen] = useState(false);
  const strip = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = strip.current;
    if (!node) return;
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      watch.disconnect();
    });
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  return <PartStrip ref={strip} current={current} total={total} className={finished && seen ? "filled" : undefined} />;
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { postPath } from "../../lib/cmsPages";
import { READ_HISTORY_EVENT, readSlugs } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";

/** The side rail's series path: every part, the one being read lit, the ones finished ticked. */
export function SeriesPanel({ series, currentSlug }: { series: SeriesRecord; currentSlug: string }) {
  const [read, setRead] = useState<Set<string>>(new Set());

  useEffect(() => {
    const sync = () => setRead(readSlugs());
    sync();
    window.addEventListener(READ_HISTORY_EVENT, sync);
    return () => window.removeEventListener(READ_HISTORY_EVENT, sync);
  }, []);

  const position = series.parts.findIndex((p) => p.slug === currentSlug) + 1;

  return (
    <section className="ly-pn" style={{ "--c": "var(--vio)" } as React.CSSProperties}>
      <h5 className="ly-pnh">
        <span>
          Series · {position} of {series.parts.length}
        </span>
        <Link href={`/series/${series.slug}`} style={{ color: "var(--vio)" }}>
          overview
        </Link>
      </h5>
      <ol className="ly-path">
        {series.parts.map((part) => {
          const current = part.slug === currentSlug;
          const state = current ? " cur" : read.has(part.slug) ? " done" : "";
          return (
            <li key={part.slug}>
              <Link className={`ly-ps${state}`} href={postPath(part.slug)} aria-current={current ? "page" : undefined}>
                <i />
                <div>
                  <b>{part.title}</b>
                  <span>
                    {part.reading_min} min{current ? " · reading" : ""}
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
      <div className="k-segs" style={{ gridTemplateColumns: `repeat(${series.parts.length}, 1fr)`, marginTop: 0 }}>
        {series.parts.map((part) => (
          <span key={part.slug} className={part.slug === currentSlug ? "v" : read.has(part.slug) ? "y" : ""} />
        ))}
      </div>
    </section>
  );
}

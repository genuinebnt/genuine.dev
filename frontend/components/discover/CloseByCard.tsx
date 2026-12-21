"use client";

import Link from "next/link";
import type { GraphNode } from "../../lib/api";
import { useReadFilter } from "./ReadFilter";

/** "Surprise me" without embeddings, second card: the nearest page in the same topic the reader hasn't read. */
export function CloseByCard({ candidates, topic }: { candidates: GraphNode[]; topic: string }) {
  const { read } = useReadFilter();
  const unread = candidates.find((page) => !read.has(page.slug));
  const page = unread ?? candidates[0];
  if (!page) return null;
  return (
    <section className="dsc-sur plain">
      <div className="k-eyebrow" style={{ "--c": "var(--grn)" } as React.CSSProperties}>
        <span className="dot" />
        {unread ? "Unread, close by" : "Close by"}
      </div>
      <h3>
        <Link href={page.href}>{page.title}</Link>
      </h3>
      <div className="dsc-bridge">
        <span>Same topic: {topic}</span>·<span>{page.reading_min} min</span>·<span>{unread ? "not read yet" : "read"}</span>
      </div>
      <div className="dsc-sur-acts">
        <Link className="k-btn go" href={page.href}>
          Read it
        </Link>
      </div>
    </section>
  );
}

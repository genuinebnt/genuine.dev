"use client";

import { useRouter } from "next/navigation";
import type { CSSProperties } from "react";
import type { WikiBook } from "../lib/wiki";
import { chapterCount, totalWikiReadingMin } from "../lib/wiki";
import { topicColor } from "../lib/topic";
import { docBreadcrumb } from "../lib/breadcrumb";

/** Grid-mode counterpart to `WikiBookList`'s row — same `.feat-card` shell every
 *  other grid view in this codebase uses. */
export function WikiGridCard({ book }: { book: WikiBook }) {
  const router = useRouter();
  const color = topicColor(book.topic);
  const href = `/wiki/${book.book}`;

  return (
    <div
      className="feat-card"
      style={{ "--item-acc": color } as CSSProperties}
      onClick={() => router.push(href)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          router.push(href);
        }
      }}
      role="link"
      tabIndex={0}
      aria-label={`Open ${book.title} wiki`}
    >
      <div className="fc-body">
        <div className="fc-toprow">
          <span className="fc-dot" style={{ background: color }} aria-hidden />
          <span className="fc-tag" style={{ color }}>
            {book.topic || "wiki"}
          </span>
        </div>
        <div className="fc-path">{docBreadcrumb("wiki", book.book, book.topic)}</div>
        <div className="fc-title">{book.title}</div>
        {book.summary && <div className="fc-summary">{book.summary}</div>}
        <div className="fc-meta">
          <span>{chapterCount(book)} chapters</span>
          <span>{totalWikiReadingMin(book)} min</span>
        </div>
      </div>
    </div>
  );
}

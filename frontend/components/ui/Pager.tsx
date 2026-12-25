"use client";

import { pageCount, pageRange } from "../../lib/pagination";
import LineIcon from "@/components/ui/LineIcon";

/** Under a list shown a page at a time: which of its rows these are, and the way to the others. */
export default function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const pages = pageCount(total, pageSize);
  const { start, end } = pageRange(page, total, pageSize);
  return (
    <div className="k-pgr">
      <span className="k-cap">{total === 0 ? "Nothing matches" : `${start}–${end} of ${total}`}</span>
      <nav className="k-pg" aria-label="Pages">
        <button type="button" disabled={page === 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <LineIcon name="left" size={14} />
        </button>
        {pageWindow(page, pages).map((n, i) =>
          n === null ? (
            <span key={`gap-${i}`}>…</span>
          ) : (
            <button key={n} type="button" className={n === page ? "on" : ""} onClick={() => onPage(n)} aria-current={n === page ? "page" : undefined}>
              {n}
            </button>
          ),
        )}
        <button type="button" disabled={page === pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <LineIcon name="right" size={14} />
        </button>
      </nav>
    </div>
  );
}

/** First, last, and the pages around the current one; `null` is a gap. */
function pageWindow(page: number, pages: number): (number | null)[] {
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

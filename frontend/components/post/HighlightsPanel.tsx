"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { dayLabel, highlightsMarkdown, useHighlights, type Highlight, type HighlightColour } from "../../lib/highlights";
import { quoteUrl } from "./highlightDom";
import { MISSING_HIGHLIGHTS_EVENT, lastMissingHighlights } from "./Highlighter";
import EmptyState from "../ui/EmptyState";

const COLOUR: Record<HighlightColour, string> = { y: "var(--warn)", v: "var(--vio)", g: "var(--grn)" };

function downloadMarkdown(list: Highlight[]) {
  const url = URL.createObjectURL(new Blob([highlightsMarkdown(list)], { type: "text/markdown" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "highlights.md";
  a.click();
  URL.revokeObjectURL(url);
}

/** This page's highlights the current version of the page no longer contains. */
function useMissing(): Set<string> {
  const [missing, setMissing] = useState(lastMissingHighlights);
  useEffect(() => {
    const onMissing = () => setMissing(lastMissingHighlights());
    window.addEventListener(MISSING_HIGHLIGHTS_EVENT, onMissing);
    return () => window.removeEventListener(MISSING_HIGHLIGHTS_EVENT, onMissing);
  }, []);
  return missing;
}

/** Every highlight as a Markdown file. */
export function ExportHighlights({ className }: { className: string }) {
  const all = useHighlights();
  if (all.length === 0) return null;
  return (
    <button className={className} type="button" onClick={() => downloadMarkdown(all)}>
      export as markdown
    </button>
  );
}

/**
 * "My highlights" (ReaderPlus board): every highlight this reader has made, this page's
 * first in reading order, then the rest newest first; exportable as Markdown. `onPick` goes to one on this page.
 */
export function HighlightsPanel({ slug, onPick, back, className = "rdl-panel" }: { slug: string; onPick: (id: string) => void; back?: ReactNode; className?: string }) {
  const all = useHighlights();
  const missing = useMissing();
  const here = all.filter((h) => h.slug === slug).sort((a, b) => a.block - b.block || a.offset - b.offset);
  const elsewhere = all.filter((h) => h.slug !== slug).sort((a, b) => b.at.localeCompare(a.at));
  const now = new Date();

  return (
    <div className={`${className} hl-panel`} role="group" aria-label="My highlights">
      {back}
      <div className="k-sech">
        <span className="t">My highlights · {all.length}</span>
        <span className="rule" />
        <ExportHighlights className="c" />
      </div>
      {all.length === 0 ? (
        <EmptyState title="No highlights yet" query="highlights" text={<>Select text in a post to highlight it<span className="k-hint">, or press H</span>. Highlights stay on this device.</>} />
      ) : (
        <div className="hlist">
          {[...here, ...elsewhere].map((h) => {
            const meta = `${h.title} · ¶${h.block + 1} · ${dayLabel(h.at, now)}`;
            const body = (
              <>
                <i aria-hidden="true" />
                <div>
                  <q>{h.quote}</q>
                  {h.note && <p>{h.note}</p>}
                  <small>{missing.has(h.id) ? `${meta} · not in this version` : meta}</small>
                </div>
              </>
            );
            const style = { "--c": COLOUR[h.colour] } as CSSProperties;
            return h.slug === slug ? (
              <button
                key={h.id}
                type="button"
                className="hitem"
                style={style}
                onClick={() => onPick(h.id)}
              >
                {body}
              </button>
            ) : (
              <Link key={h.id} className="hitem" style={style} href={quoteUrl(h.href, h.quote)}>
                {body}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

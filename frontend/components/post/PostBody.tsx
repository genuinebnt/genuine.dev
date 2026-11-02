"use client";

import { useEffect, useRef } from "react";
import { activateRenderedDoc, highlightCodeLineFromHash } from "../DocInteractive";
import { GlossaryTerms } from "./GlossaryTerms";
import { Highlighter, type HighlightPage } from "./Highlighter";
import { LinkPreview } from "./LinkPreview";

/**
 * The rendered article in the reading column, with its interactive parts switched on:
 * code copy, players, notes, heading anchors, diagrams, math, link previews and the
 * reader's highlights.
 */
export function PostBody({
  lede,
  html,
  page,
}: {
  lede: string | null;
  html: string;
  /** The published page, for highlights. A draft under review has none: selecting there starts a comment. */
  page?: HighlightPage;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const deactivate = activateRenderedDoc(root, { runSlug: page?.slug });
    // `#L12` links to a line of code.
    highlightCodeLineFromHash();
    window.addEventListener("hashchange", highlightCodeLineFromHash);
    return () => {
      deactivate();
      window.removeEventListener("hashchange", highlightCodeLineFromHash);
    };
  }, [html, page?.slug]);

  return (
    <div className="px">
      {lede && <p className="px-lede">{lede}</p>}
      <div ref={ref} className="px-body" dangerouslySetInnerHTML={{ __html: html }} />
      <LinkPreview rootRef={ref} />
      <GlossaryTerms rootRef={ref} html={html} />
      {page && <Highlighter rootRef={ref} page={page} />}
    </div>
  );
}

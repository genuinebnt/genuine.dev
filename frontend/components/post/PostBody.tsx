"use client";

import { useEffect, useRef } from "react";
import { activateRenderedDoc, highlightCodeLineFromHash } from "../DocInteractive";
import { FigureRefs } from "./FigureRefs";
import { GlossaryTerms } from "./GlossaryTerms";
import { Highlighter, type HighlightPage } from "./Highlighter";
import { LinkPreview } from "./LinkPreview";
import { SymbolPeeks, type EarlierPart } from "./SymbolPeeks";
import { applyWideFigures } from "../../lib/wideFiguresDom";

/**
 * The rendered article in the reading column, with its interactive parts switched on:
 * code copy, players, notes, heading anchors, diagrams, math, link previews and the
 * reader's highlights.
 */
export function PostBody({
  lede,
  html,
  page,
  earlier = [],
  contained = false,
}: {
  lede: string | null;
  html: string;
  /** The published page, for highlights. A draft under review has none: selecting there starts a comment. */
  page?: HighlightPage;
  /** The parts of its series before this one, whose code the names in this post can point back to. */
  earlier?: EarlierPart[];
  /** Inside a stacked pane (M262): wide figures stay in the pane's own width instead of breaking out of the reading column. */
  contained?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const deactivate = activateRenderedDoc(root, { runSlug: page?.slug });
    // `#L12` links to a line of code.
    highlightCodeLineFromHash();
    window.addEventListener("hashchange", highlightCodeLineFromHash);
    const widen = () => applyWideFigures(root);
    if (!contained) widen();
    if (!contained) window.addEventListener("resize", widen);
    return () => {
      window.removeEventListener("resize", widen);
      deactivate();
      window.removeEventListener("hashchange", highlightCodeLineFromHash);
    };
  }, [html, page?.slug, contained]);

  return (
    <div className="px">
      {lede && <p className="px-lede">{lede}</p>}
      <div ref={ref} className="px-body" dangerouslySetInnerHTML={{ __html: html }} />
      <LinkPreview rootRef={ref} />
      <SymbolPeeks rootRef={ref} earlier={earlier} />
      <FigureRefs rootRef={ref} html={html} />
      <GlossaryTerms rootRef={ref} html={html} />
      {page && <Highlighter rootRef={ref} page={page} />}
    </div>
  );
}

"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { activateRenderedDoc, highlightCodeLineFromHash } from "../DocInteractive";
import { drawDiagramsOnView } from "../../lib/drawDiagrams";
import { playFigureEntrances } from "../../lib/figureEntrances";
import { oncePageSettled } from "../../lib/pageSettled";
import { linkDrawings } from "../../lib/linkDrawings";
import { codeParts } from "../../lib/inlineCode";
import { CitationMarks } from "./CitationMarks";
import { FigureRefs } from "./FigureRefs";
import { GlossaryTerms } from "./GlossaryTerms";
import { Highlighter, type HighlightPage } from "./Highlighter";
import { LinkPreview } from "./LinkPreview";
import type { LinkedPage } from "../../lib/linkPreview";
import { SymbolPeeks, type EarlierPart } from "./SymbolPeeks";
import type { Citation } from "../../lib/citationDom";

const NO_CITATIONS: Citation[] = [];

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
  citations = NO_CITATIONS,
  linked,
}: {
  lede: string | null;
  html: string;
  /** The published page, for highlights. A draft under review has none: selecting there starts a comment. */
  page?: HighlightPage;
  /** The parts of its series before this one, whose code the names in this post can point back to. */
  earlier?: EarlierPart[];
  /** The references tied to a sentence of this post, each marked [n] after that sentence. */
  citations?: Citation[];
  /** The posts it links to, for their preview cards (`linkedPosts`). */
  linked?: LinkedPage[];
}) {
  const ref = useRef<HTMLDivElement>(null);

  // What changes the article's own markup is done before it is first drawn, so the page is worked out once with everything in it.
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const deactivate = activateRenderedDoc(root, { runSlug: page?.slug });
    const unlinkDrawings = linkDrawings(root);
    return () => {
      unlinkDrawings();
      deactivate();
    };
  }, [html, page?.slug]);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let stopFigures = () => {};
    // Here and not in `activateRenderedDoc`: the editor redraws its preview on every change.
    const callOff = oncePageSettled(() => {
      const stops = [drawDiagramsOnView(root), playFigureEntrances(root)];
      stopFigures = () => stops.forEach((stop) => stop());
    });
    // `#L12` links to a line of code.
    highlightCodeLineFromHash();
    window.addEventListener("hashchange", highlightCodeLineFromHash);
    return () => {
      callOff();
      stopFigures();
      window.removeEventListener("hashchange", highlightCodeLineFromHash);
    };
  }, [html]);

  return (
    <div className="px">
      {lede && (
        <p className="px-lede">
          {codeParts(lede).map((part, at) => (part.code ? <code key={at}>{part.text}</code> : part.text))}
        </p>
      )}
      <div ref={ref} className="px-body" dangerouslySetInnerHTML={{ __html: html }} />
      <LinkPreview rootRef={ref} linked={linked} />
      <SymbolPeeks rootRef={ref} earlier={earlier} />
      <FigureRefs rootRef={ref} html={html} />
      <GlossaryTerms rootRef={ref} html={html} />
      <CitationMarks rootRef={ref} html={html} citations={citations} />
      {page && <Highlighter rootRef={ref} page={page} />}
    </div>
  );
}

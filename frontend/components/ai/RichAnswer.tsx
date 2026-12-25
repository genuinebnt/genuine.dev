"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { Heading } from "../../lib/api";
import { answerHtml, type LinkPolicy } from "../../lib/agent/answer";
import { referencesToMarkdown, settleDirectives } from "../../lib/ai/answerText";
import { loadRenderer, rendererIfLoaded, type Renderer } from "../../lib/editor/renderWasm";
import { activateRenderedDoc } from "../DocInteractive";
import { LinkPreview } from "../post/LinkPreview";

/**
 * One AI reply, drawn the way a post is drawn (board 39, M432): Markdown, the site's `:::` directives and highlighted code with
 * Copy, in the page's own theme. Every place a reply appears uses this one part, so a new theme, accent or code font reaches them all.
 *
 * `links` says where the reply may lead (the owner's assistant: anywhere; a reader's: only this post and this site). A reader's reply
 * passes the post's `headings` so a "[§ Heading]" citation becomes a jump. While `streaming`, a `:::` block that has not closed waits
 * as plain lines (M434). The Markdown source is never shown in place of the reply while the renderer is on its way: dots wait there.
 * Only if it can't load does the reply show as plain text, so nothing stays hidden.
 */
export default function RichAnswer({
  text,
  streaming,
  links = "anywhere",
  headings,
  placed = false,
}: {
  text: string;
  streaming: boolean;
  links?: LinkPolicy;
  headings?: Heading[];
  /** The block still being written has a place of its own below, so its plain lines are not shown. */
  placed?: boolean;
}) {
  const [renderer, setRenderer] = useState<Renderer | null>(rendererIfLoaded);
  const [unavailable, setUnavailable] = useState(false);
  const shown = useDeferredValue(text);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (renderer) return;
    let live = true;
    loadRenderer()
      .then((loaded) => live && setRenderer(loaded))
      .catch(() => live && setUnavailable(true));
    return () => {
      live = false;
    };
  }, [renderer]);

  const { ready, held } = useMemo(() => {
    const cited = headings ? referencesToMarkdown(shown, headings) : shown;
    return streaming ? settleDirectives(cited) : { ready: cited, held: "" };
  }, [shown, streaming, headings]);
  const html = useMemo(() => (renderer ? answerHtml(renderer.render(ready).html, links) : null), [renderer, ready, links]);
  const prop = useMemo(() => (html == null ? null : { __html: html }), [html]);

  useEffect(() => {
    const element = root.current;
    return element && html != null ? activateRenderedDoc(element) : undefined;
  }, [html]);

  if (!renderer && !unavailable) {
    return (
      <span className="ans-dots" role="status" aria-label="Loading the answer">
        <i />
        <i />
        <i />
      </span>
    );
  }
  if (!prop) {
    return (
      <p className="answer ag-plain">
        {text}
        {streaming && <span className="caret" />}
      </p>
    );
  }
  return (
    <div className="ag-rich">
      <div ref={root} data-own-motion="" className={`ag-ans${streaming && !held ? " streaming" : ""}`} dangerouslySetInnerHTML={prop} />
      <LinkPreview rootRef={root} />
      {held && !placed && <p data-own-motion="" className="ag-held streaming">{held}</p>}
    </div>
  );
}

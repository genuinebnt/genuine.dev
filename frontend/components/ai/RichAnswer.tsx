"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { Heading } from "../../lib/api";
import { answerHtml, type LinkPolicy } from "../../lib/agent/answer";
import { referencesToMarkdown, settleDirectives } from "../../lib/ai/answerText";
import { loadRenderer, rendererIfLoaded, type Renderer } from "../../lib/editor/renderWasm";
import { activateRenderedDoc } from "../DocInteractive";

/**
 * One AI reply, drawn the way a post is drawn (board 39, M432): Markdown, the site's `:::` directives and highlighted code with
 * Copy, in the page's own theme. Every place a reply appears uses this one part, so a new theme, accent or code font reaches them all.
 *
 * `links` says where the reply may lead (the owner's assistant: anywhere; a reader's: only this post and this site). A reader's reply
 * passes the post's `headings` so a "[§ Heading]" citation becomes a jump. While `streaming`, a `:::` block that has not closed waits
 * as plain lines (M434). Until the renderer has loaded, or if it can't, the reply shows as plain text so nothing is ever hidden.
 */
export default function RichAnswer({
  text,
  streaming,
  links = "anywhere",
  headings,
}: {
  text: string;
  streaming: boolean;
  links?: LinkPolicy;
  headings?: Heading[];
}) {
  const [renderer, setRenderer] = useState<Renderer | null>(rendererIfLoaded);
  const shown = useDeferredValue(text);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (renderer) return;
    let live = true;
    loadRenderer()
      .then((loaded) => live && setRenderer(loaded))
      .catch(() => undefined);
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
      <div ref={root} className={`ag-ans${streaming && !held ? " streaming" : ""}`} dangerouslySetInnerHTML={prop} />
      {held && <p className="ag-held streaming">{held}</p>}
    </div>
  );
}

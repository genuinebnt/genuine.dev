"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { answerHtml } from "../../../lib/agent/answer";
import { loadRenderer, rendererIfLoaded, type Renderer } from "../../../lib/editor/renderWasm";
import { activateRenderedDoc } from "../../DocInteractive";

/**
 * One answer, rendered the way a post renders: Markdown, directives, highlighted code with Copy. Until the renderer has
 * loaded (or if it can't load) the answer shows as plain text, so nothing the model said is ever hidden.
 */
export default function AnswerBody({ text, streaming }: { text: string; streaming: boolean }) {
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

  const html = useMemo(() => (renderer ? answerHtml(renderer.render(shown).html) : null), [renderer, shown]);
  const prop = useMemo(() => (html == null ? null : { __html: html }), [html]);

  useEffect(() => {
    const element = root.current;
    return element && html != null ? activateRenderedDoc(element) : undefined;
  }, [html]);

  if (!prop) {
    return (
      <p className="answer">
        {text}
        {streaming && <span className="caret" />}
      </p>
    );
  }
  return <div ref={root} className={`ag-ans${streaming ? " streaming" : ""}`} dangerouslySetInnerHTML={prop} />;
}

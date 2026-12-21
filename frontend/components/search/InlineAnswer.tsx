"use client";

import { useEffect, useState } from "react";
import { adminPreview } from "../../lib/admin/client";
import type { Source } from "../../lib/agent/sources";
import { RenderedAnswer } from "./AskPanel";

/** One question asked from the Ask row of All, and how far it has got. */
export type InlineAsk =
  | { id: number; query: string; phase: "asking" }
  | { id: number; query: string; phase: "done"; text: string; thread: string | null; sources: Source[] }
  | { id: number; query: string; phase: "failed"; error: string };

/**
 * The answer under the Ask row, the sources it used as chips, and "Open in panel →" (board 20: ordinary results stay below it).
 * The answer is rendered by the site's own renderer, as in the ✦ Ask tab.
 */
export function InlineAnswer({ ask, onOpenPanel, onOpen }: { ask: InlineAsk; onOpenPanel: (() => void) | null; onOpen: (href: string) => void }) {
  const text = ask.phase === "done" ? ask.text : null;
  const [rendered, setRendered] = useState<{ text: string; html: string } | null>(null);
  useEffect(() => {
    if (text === null) return;
    let current = true;
    adminPreview(text)
      .then(({ html }) => current && setRendered({ text, html }))
      // The plain words below stand in when the page cannot be rendered.
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [text]);

  if (ask.phase === "asking") {
    return (
      <div className="sp-inline" aria-live="polite">
        <span className="k-typing" aria-label="Answering">
          <i />
          <i />
          <i />
        </span>
      </div>
    );
  }
  if (ask.phase === "failed") {
    return (
      <div className="sp-inline" role="alert">
        <p className="sp-ans-err">{ask.error}</p>
      </div>
    );
  }
  return (
    <div className="sp-inline">
      {rendered?.text === ask.text ? <RenderedAnswer html={rendered.html} /> : <p>{ask.text}</p>}
      <div className="sp-src">
        {ask.sources.map((source) => (
          <button key={source.href} type="button" className="k-chip sm" onClick={() => onOpen(source.href)}>
            {source.title}
          </button>
        ))}
        {onOpenPanel && (
          <button type="button" className="k-chip sm sp-src-go" onClick={onOpenPanel}>
            Open in panel →
          </button>
        )}
      </div>
    </div>
  );
}

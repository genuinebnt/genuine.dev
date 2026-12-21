"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useLayoutEffect, useState } from "react";
import type { EditorSession } from "./useEditorSession";
import { Rendered } from "./Rendered";

/**
 * The card under the block the assistant is writing for (Agent board, "Editor · selection tooltip and block
 * composer"): what would be written, the renderer's verdict, and Accept, Try again or Discard. Nothing
 * reaches the draft until Accept.
 */
export function ComposeCard({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const { editor, composer, aiModel } = session;
  const { state } = composer;
  const [top, setTop] = useState<number | null>(null);
  const [tweak, setTweak] = useState("");
  const asked = state.phase === "idle" ? null : state.asked;

  useLayoutEffect(() => {
    if (!asked || !editor || !column) return setTop(null);
    const { doc } = editor.state;
    let pos = Math.min(Math.max(asked.target.mode === "replace" ? asked.target.to : asked.target.from, 1), Math.max(doc.content.size - 1, 1));
    // A block boundary reports the box of the block after it; the card belongs under the block before it.
    if (doc.resolve(pos).depth === 0 && doc.resolve(pos).nodeBefore) pos -= 1;
    const bottom = editor.view.coordsAtPos(pos).bottom;
    setTop(bottom - column.getBoundingClientRect().top + 10);
  }, [asked, editor, column]);

  useEffect(() => setTweak(""), [state.phase]);

  // ⌘↵ takes it, Esc drops it, wherever the focus is while the card is open.
  useEffect(() => {
    if (state.phase !== "ready" && state.phase !== "working") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && state.phase === "ready") {
        event.preventDefault();
        composer.accept();
      } else if (event.key === "Escape" && (event.target as HTMLElement | null)?.closest?.(".ed-compose")) {
        composer.discard();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [state.phase, composer]);

  if (!editor || state.phase === "idle" || top === null) return null;

  const { target, instruction } = state.asked;
  const index = editor.state.doc.resolve(Math.min(target.mode === "replace" ? target.to : target.from, editor.state.doc.content.size)).index(0);
  const where = target.mode === "replace" ? "Replace selection" : index === 0 ? "Insert block · at the start" : `Insert block · after ¶ ${index}`;

  return (
    <div className="ed-aicard ag-cardx" style={{ top, left: 0 }} role="group" aria-label="Assistant proposal">
      <div className="ph">
        <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
        </svg>
        <span>{where}</span>
        <span className="sp" />
        {state.phase === "ready" && (
          <span className="tp" style={{ "--c": state.verdict.kind === "verified" ? "var(--grn)" : "var(--warn)" } as React.CSSProperties}>
            {state.verdict.kind === "verified" ? "verified" : "needs a look"}
          </span>
        )}
        {aiModel && state.phase !== "ready" && <span className="cap">{aiModel}</span>}
      </div>

      {state.phase === "working" && (
        <>
          <p className="sub" role="status">
            Writing “{instruction.length > 80 ? `${instruction.slice(0, 79)}…` : instruction}”
          </p>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
          <div className="k-ai-acts">
            <button type="button" onClick={composer.discard}>
              Stop <kbd>esc</kbd>
            </button>
          </div>
        </>
      )}

      {state.phase === "failed" && (
        <>
          <p className="sub" role="alert">
            {state.message}
          </p>
          <div className="k-ai-acts">
            <button type="button" className="go" onClick={() => composer.retry()}>
              Try again
            </button>
            <button type="button" onClick={composer.discard}>
              Discard
            </button>
          </div>
        </>
      )}

      {state.phase === "ready" && (
        <>
          <p className="sub">{state.summary}</p>
          {state.verdict.kind === "needs-a-look" && (
            <div className="issue" role="alert">
              {state.verdict.problems.map((problem) => (
                <span key={problem}>{problem}</span>
              ))}
              <span>It was shown {state.verdict.problems.length === 1 ? "this" : "these"} and asked to fix {state.verdict.problems.length === 1 ? "it" : "them"}; this is what is left.</span>
            </div>
          )}
          {state.stale && (
            <div className="issue" role="alert">
              <span>The draft changed while this was being written, so it was not applied. Try again to write it against what is there now.</span>
            </div>
          )}
          <div className="pv">
            <Rendered markdown={state.result.markdown} />
          </div>
          <form
            className="tw"
            onSubmit={(event) => {
              event.preventDefault();
              if (tweak.trim()) composer.retry(tweak);
            }}
          >
            <input {...fieldProps("chat")} value={tweak} onChange={(event) => setTweak(event.target.value)} placeholder="Tweak it: shorter, less formal, add an example…" aria-label="Tweak the answer" />
            <button type="submit" disabled={!tweak.trim()}>
              Apply
            </button>
          </form>
          <div className="k-ai-acts">
            {state.stale ? (
              <button type="button" className="go" onClick={() => composer.retry()}>
                Try again
              </button>
            ) : (
              <button type="button" className="go" onClick={() => composer.accept()}>
                {state.verdict.kind === "verified" ? "Accept" : "Insert anyway"} <kbd>⌘↵</kbd>
              </button>
            )}
            {target.mode === "replace" && !state.stale && (
              <button type="button" onClick={() => composer.accept("below")}>
                Add below instead
              </button>
            )}
            {!state.stale && (
              <button type="button" onClick={() => composer.retry()}>
                Try again
              </button>
            )}
            <button type="button" onClick={composer.discard}>
              Discard
            </button>
          </div>
        </>
      )}
    </div>
  );
}

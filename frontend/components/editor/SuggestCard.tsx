"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { lengthChange, mixText, sentencesOf } from "../../lib/editor/suggest";
import FillBar from "../ui/FillBar";
import { InlineMarkdown } from "./Rendered";
import type { EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";
import ErrorNote from "../ui/ErrorNote";

const LETTERS = ["A", "B", "C"];

/**
 * Suggest (board "Editor · select anything": three versions, pick or mix): the versions side by side under the block
 * they would replace. Use writes the chosen one (or the mix) as one undo step; Mix picks sentences across versions; Tweak asks
 * again. Nothing reaches the draft until Use.
 */
export function SuggestCard({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const { editor, suggest, aiModel } = session;
  const { state } = suggest;
  const [top, setTop] = useState<number | null>(null);
  const [tweak, setTweak] = useState("");
  const card = useRef<HTMLDivElement>(null);
  const asked = state.phase === "idle" ? null : state.asked;

  useLayoutEffect(() => {
    if (!asked || !editor || !column) return setTop(null);
    const { doc } = editor.state;
    const range = asked.held.now();
    let pos = Math.min(Math.max(range.to, 1), Math.max(doc.content.size - 1, 1));
    // A block boundary reports the box of the block after it; the card belongs under the block before it.
    if (doc.resolve(pos).depth === 0 && doc.resolve(pos).nodeBefore) pos -= 1;
    setTop(editor.view.coordsAtPos(pos).bottom - column.getBoundingClientRect().top + 10);
  }, [asked, editor, column]);

  useEffect(() => setTweak(""), [state.phase]);

  // The card grows when the versions arrive; what does not fit under the selection is scrolled to.
  useEffect(() => {
    if (top !== null) card.current?.scrollIntoView({ block: "nearest" });
  }, [state.phase, top]);

  // ⌘↵ uses the chosen version, Esc closes the card, wherever the focus is while it is open.
  useEffect(() => {
    if (state.phase === "idle") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && state.phase === "ready") {
        event.preventDefault();
        suggest.use();
      } else if (event.key === "Escape" && (event.target as HTMLElement | null)?.closest?.(".ed-suggest")) {
        suggest.close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [state.phase, suggest]);

  if (!editor || state.phase === "idle" || top === null) return null;
  const preview = state.asked.original;
  const mixing = state.phase === "ready" ? state.mix : null;

  return (
    <div ref={card} className="ed-aicard ed-suggest ag-cardx" style={{ top, left: 0 }} role="group" aria-label="Three versions of the selection">
      <div className="ph">
        <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
        </svg>
        <span>{mixing ? "Mix · tap sentences in the order you want" : "Suggest · selection"}</span>
        <span className="sp" />
        <span className="cap">{state.phase === "working" ? "asking…" : state.phase === "ready" ? (mixing ? `${mixing.length} picked` : `${state.versions.length} versions · one call`) : aiModel}</span>
      </div>

      {state.phase === "working" && (
        <>
          <Working label={`Writing versions of “${preview.length > 80 ? `${preview.slice(0, 79)}…` : preview}”`} />
          <FillBar fraction={null} />
          <div className="k-ai-acts">
            <button type="button" onClick={suggest.close}>
              Stop <kbd>esc</kbd>
            </button>
          </div>
        </>
      )}

      {state.phase === "failed" && (
        <>
          <ErrorNote>
            {state.message}
          </ErrorNote>
          <div className="k-ai-acts">
            <button type="button" className="go" onClick={suggest.retry}>
              Try again
            </button>
            <button type="button" onClick={suggest.close}>
              Close
            </button>
          </div>
        </>
      )}

      {state.phase === "ready" && state.stale && (
        <ErrorNote tone="warn">
          <span>The text changed while this was being written, so nothing was applied. Ask again to write against what is there now.</span>
        </ErrorNote>
      )}

      {state.phase === "ready" && !mixing && (
        <>
          <div className="ed-versions" role="radiogroup" aria-label="Versions">
            {state.versions.map((version, index) => (
              <button key={index} type="button" role="radio" aria-checked={state.chosen === index} className={`ed-v${state.chosen === index ? " on" : ""}`} onClick={() => suggest.choose(index)}>
                <span className="n">{LETTERS[index]}</span>
                <span className="tx">
                  <InlineMarkdown markdown={version} />
                </span>
                <span className="m">{lengthChange(preview, version)}</span>
              </button>
            ))}
          </div>
          <form
            className="tw"
            onSubmit={(event) => {
              event.preventDefault();
              if (tweak.trim()) suggest.tweak(tweak.trim());
            }}
          >
            <input {...fieldProps("chat")} value={tweak} onChange={(event) => setTweak(event.target.value)} placeholder="Tweak all three: shorter, less formal…" aria-label="Tweak the versions" />
            <button type="submit" disabled={!tweak.trim()}>
              Tweak
            </button>
          </form>
          <div className="k-ai-acts">
            <button type="button" className="go" disabled={state.stale} onClick={suggest.use}>
              Use {LETTERS[state.chosen]} <kbd>⌘↵</kbd>
            </button>
            <button type="button" onClick={suggest.startMix}>
              Mix…
            </button>
            <button type="button" onClick={suggest.close}>
              Close <kbd>esc</kbd>
            </button>
          </div>
        </>
      )}

      {state.phase === "ready" && mixing && (
        <>
          {state.versions.map((version, versionIndex) => (
            <div key={versionIndex} className="ed-mixrow">
              <span className="n">{LETTERS[versionIndex]}</span>
              {sentencesOf(version).map((sentence, sentenceIndex) => {
                const order = mixing.findIndex((entry) => entry.version === versionIndex && entry.sentence === sentenceIndex);
                return (
                  <button key={sentenceIndex} type="button" className={`k-chip sm${order >= 0 ? " on" : ""}`} aria-pressed={order >= 0} onClick={() => suggest.pick({ version: versionIndex, sentence: sentenceIndex })}>
                    {order >= 0 && <b>{order + 1}</b>} <InlineMarkdown markdown={sentence} />
                  </button>
                );
              })}
            </div>
          ))}
          <div className="ed-q">{mixing.length > 0 ? <InlineMarkdown markdown={mixText(state.versions, mixing)} /> : "Tap a sentence to start the mix."}</div>
          <div className="k-ai-acts">
            <button type="button" className="go" disabled={mixing.length === 0 || state.stale} onClick={suggest.use}>
              Use the mix <kbd>⌘↵</kbd>
            </button>
            <button type="button" disabled={mixing.length === 0} onClick={suggest.clearMix}>
              Clear
            </button>
            <button type="button" onClick={suggest.endMix}>
              Back
            </button>
          </div>
        </>
      )}
    </div>
  );
}

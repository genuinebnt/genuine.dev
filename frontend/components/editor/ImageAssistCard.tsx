"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useLayoutEffect, useState } from "react";
import { altIsMissing } from "../../lib/editor/blockActions";
import FillBar from "../ui/FillBar";
import type { EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";
import ErrorNote from "../ui/ErrorNote";

/**
 * The proposal for an image's alt text or screen-reader description (board "Editor · select anything, states and places",
 * Image · alt text proposal): what is there now, what is proposed, an honest note that the model does not see the picture,
 * Tweak, and Use. Nothing is written until Use.
 */
export function ImageAssistCard({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const { editor, imageAssist, aiModel } = session;
  const { state } = imageAssist;
  const [top, setTop] = useState<number | null>(null);
  const [tweak, setTweak] = useState("");
  const pos = state.phase === "idle" ? null : state.pos;

  useLayoutEffect(() => {
    if (pos === null || !editor || !column) return setTop(null);
    const dom = editor.view.nodeDOM(pos);
    setTop(dom instanceof HTMLElement ? dom.getBoundingClientRect().bottom - column.getBoundingClientRect().top + 10 : null);
  }, [pos, editor, column]);

  useEffect(() => setTweak(""), [state.phase]);

  useEffect(() => {
    if (state.phase === "idle") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && state.phase === "ready") {
        event.preventDefault();
        imageAssist.use();
      } else if (event.key === "Escape" && (event.target as HTMLElement | null)?.closest?.(".ed-imgassist")) {
        imageAssist.close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [state.phase, imageAssist]);

  if (!editor || state.phase === "idle" || top === null) return null;
  const title = state.kind === "alt" ? "Alt text" : "Description for a screen reader";
  return (
    <div className="ed-aicard ed-imgassist ag-cardx" style={{ top, left: 0 }} role="group" aria-label={`${title}: proposal for the image`}>
      <div className="ph">
        <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
        </svg>
        <span>{title} · image</span>
        <span className="sp" />
        <span className="tp" style={{ "--c": "var(--warn)" } as React.CSSProperties}>
          {state.phase === "working" ? "asking…" : "from the file name and nearby text"}
        </span>
      </div>

      {state.phase === "working" && (
        <>
          <Working label={state.kind === "alt" ? "Writing alt text" : "Writing a description"} />
          <FillBar fraction={null} />
          <div className="k-ai-acts">
            <button type="button" onClick={imageAssist.close}>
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
            <button type="button" className="go" onClick={() => void imageAssist.run(state.pos, state.kind)}>
              Try again
            </button>
            <button type="button" onClick={imageAssist.close}>
              Close
            </button>
          </div>
        </>
      )}

      {state.phase === "ready" && (
        <>
          <div className="ed-md">
            <b>Now</b>
            <span>{altIsMissing(state.current) ? "(none)" : state.current}</span>
            <b>Proposed</b>
            <span>{state.proposed}</span>
          </div>
          <p className="sub">{aiModel ? "It cannot see the picture unless a vision model is set; check that this describes it." : "Check that this describes the picture."}</p>
          <form
            className="tw"
            onSubmit={(event) => {
              event.preventDefault();
              if (tweak.trim()) imageAssist.tweak(tweak.trim());
            }}
          >
            <input {...fieldProps("chat")} value={tweak} onChange={(event) => setTweak(event.target.value)} placeholder="Tweak it: shorter, mention the colours…" aria-label="Tweak the text" />
            <button type="submit" disabled={!tweak.trim()}>
              Apply
            </button>
          </form>
          <div className="k-ai-acts">
            <button type="button" className="go" onClick={imageAssist.use}>
              Use as alt text <kbd>⌘↵</kbd>
            </button>
            <button type="button" onClick={imageAssist.close}>
              Reject <kbd>esc</kbd>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

"use client";

import { fieldProps } from "@/lib/fieldKinds";
import type { CSSProperties } from "react";
import { boundary, defaultSeriesName } from "../../lib/editor/split";
import type { EditorSession } from "./useEditorSession";

const tone = (color: string) => ({ "--c": color }) as CSSProperties;
const words = (count: number) => `${count.toLocaleString("en-US")} w`;

/**
 * Split into a series, as one quiet card in Checks (EditorAssist board "Editor · visual pass, split into a series", the
 * proposal, made and too-short states): the parts the post would become, each with its title, the words it keeps and the
 * recap it opens with. Accepting makes drafts and a draft series, publishes nothing and says how to undo it.
 */
export function SplitCard({ session }: { session: EditorSession }) {
  const { split, aiModel, fields } = session;
  const { state } = split;
  if (state.phase === "idle") {
    return (
      <div className="ag-cardx ed-split" role="group" aria-label="Split into a series" data-tile="editor-split-card">
        <div className="ph">
          <span>✦ Split into a series</span>
        </div>
        <p className="sub">For a long post: cut it at its headings into parts that read alone, each linking to the one before and after. The assistant names the parts; nothing is published.</p>
        <div className="k-ai-acts">
          <button type="button" className="go" disabled={!aiModel} onClick={() => void split.run()}>
            Look for parts
          </button>
        </div>
      </div>
    );
  }

  const chip =
    state.phase === "working"
      ? { text: "naming the parts", color: "var(--vio)" }
      : state.phase === "short"
        ? { text: "too short", color: "var(--warn)" }
        : state.phase === "proposal"
          ? { text: `${state.parts.length} parts · drafts`, color: "var(--vio)" }
          : state.phase === "made"
            ? { text: state.undone ? "undone" : "made", color: state.undone ? "var(--dim)" : "var(--grn)" }
            : { text: "failed", color: "var(--bad)" };

  return (
    <div className="ag-cardx ed-split" role="group" aria-label="Split into a series" data-tile="editor-split-card">
      <div className="ph">
        <span>✦ Split into a series</span>
        <span className="sp" />
        <span className="tp" style={tone(chip.color)}>
          {chip.text}
        </span>
      </div>

      {state.phase === "working" && (
        <>
          <p className="sub" role="status">
            Cut at the headings; asking the assistant to name each part…
          </p>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
          <div className="k-ai-acts">
            <button type="button" onClick={split.reset}>
              Stop
            </button>
          </div>
        </>
      )}

      {state.phase === "short" && (
        <>
          <p className="sub">{state.reason}</p>
          <div className="k-ai-acts">
            <button type="button" onClick={split.reset}>
              Close
            </button>
          </div>
        </>
      )}

      {state.phase === "failed" && (
        <>
          <p className="sub" role="alert">
            {state.message} Nothing was made.
          </p>
          <div className="k-ai-acts">
            <button type="button" className="go" onClick={() => void split.run()}>
              Try again
            </button>
            <button type="button" onClick={split.reset}>
              Close
            </button>
          </div>
        </>
      )}

      {state.phase === "proposal" && (
        <>
          <p className="sub">“{fields.title.trim() || "This post"}” is {words(state.parts.reduce((sum, part) => sum + part.words, 0)).replace(" w", " words")}. Cut at headings so each part reads alone. Nothing is published.</p>
          {state.editing && (
            <label className="ed-part-name">
              <span>Series name</span>
              <input
                {...fieldProps("text")}
                value={state.seriesName}
                placeholder={defaultSeriesName(fields.title)}
                aria-label="Series name"
                onChange={(event) => split.setSeriesName(event.target.value)}
              />
            </label>
          )}
          {state.parts.map((part, index) => (
            <div key={part.from} className="ed-part">
              <span className="n">{index + 1}</span>
              {state.editing ? (
                <input {...fieldProps("text")} className="t" value={part.title} aria-label={`Title of part ${index + 1}`} onChange={(event) => split.setTitle(index, event.target.value)} />
              ) : (
                <span className="t">{part.title}</span>
              )}
              <em>{words(part.words)}</em>
              <small>{boundary(state.parts, index)}</small>
              {part.recap && <span className="rc">Recap: {part.recap}</span>}
            </div>
          ))}
          <p className="sub">
            Each part links to the one before and after. The series is a draft named “{state.seriesName.trim() || defaultSeriesName(fields.title)}”.
          </p>
          {state.error && (
            <p className="sub ed-part-err" role="alert">
              {state.error} Nothing was made.
            </p>
          )}
          <div className="k-ai-acts">
            <button type="button" className="go" disabled={state.saving} onClick={() => void split.create()}>
              {state.saving ? "Making drafts…" : `Create ${state.parts.length} drafts and the series`}
            </button>
            <button type="button" aria-pressed={state.editing} onClick={split.toggleEditing}>
              {state.editing ? "Done editing" : "Edit titles"}
            </button>
            <button type="button" onClick={split.reset}>
              Close
            </button>
          </div>
        </>
      )}

      {state.phase === "made" && (
        <>
          <p className="sub">
            {state.undone
              ? `The ${state.count} drafts and the series “${state.seriesName}” were removed. The original post was never touched.`
              : `${state.count} drafts and the draft series “${state.seriesName}” were made. The original post is untouched.`}
          </p>
          <div className="k-ai-acts">
            {!state.undone && state.journal && (
              <button type="button" onClick={() => void split.undo()}>
                Undo
              </button>
            )}
            {!state.undone && (
              <button type="button" className="go" onClick={() => window.open("/admin/series", "_blank", "noopener")}>
                Open the series
              </button>
            )}
            <button type="button" onClick={split.reset}>
              Close
            </button>
          </div>
          {!state.undone && !state.journal && <p className="sub">This change could not be written to the journal, so Undo is not offered; remove the drafts from the Library.</p>}
        </>
      )}
    </div>
  );
}

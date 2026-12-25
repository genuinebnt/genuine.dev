"use client";

import { useEffect, useLayoutEffect, useState, type KeyboardEvent } from "react";
import { changedPart, reportLine } from "../../lib/editor/visual";
import FillBar from "../ui/FillBar";
import { Rendered } from "./Rendered";
import type { EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";
import ErrorNote from "../ui/ErrorNote";

/** Words of a sentence the card quotes before it cuts them with an ellipsis. */
const QUOTE_WORDS = 14;
/** Sentences the meaning check lists before it says how many more there are. */
const LISTED = 4;

function quoted(sentence: string): string {
  const words = sentence.split(/\s+/);
  return `“${words.length > QUOTE_WORDS ? `${words.slice(0, QUOTE_WORDS).join(" ")}…` : sentence}”`;
}

function quotedList(sentences: string[]): string {
  const more = sentences.length - LISTED;
  return `${sentences.slice(0, LISTED).map(quoted).join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
}

/**
 * "Make it visual" (Editor board "convert and make it visual"): two or three layouts of a section drawn live by the
 * renderer, with what each keeps of the words and whether the accessibility and motion audit passes. Nothing reaches
 * the draft until "Use layout N", which is one undo step.
 */
export function VisualCard({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const { editor, visual, aiModel } = session;
  const { state } = visual;
  const [top, setTop] = useState<number | null>(null);
  const scope = state.phase === "idle" ? null : state.asked.scope;

  useLayoutEffect(() => {
    if (!scope || !editor || !column) return setTop(null);
    if (scope.whole) return setTop(12);
    const { doc } = editor.state;
    const pos = Math.min(Math.max(scope.to - 1, 1), Math.max(doc.content.size - 1, 1));
    setTop(editor.view.coordsAtPos(pos).bottom - column.getBoundingClientRect().top + 10);
  }, [scope, editor, column]);

  useEffect(() => {
    if (state.phase === "idle") return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && (event.target as HTMLElement | null)?.closest?.(".ed-vis, .ProseMirror")) visual.close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [state.phase, visual]);

  if (!editor || state.phase === "idle" || top === null) return null;

  const title = state.asked.scope.whole ? "the whole post" : `“${state.asked.scope.heading}”`;
  const header = (chip?: { text: string; tone: string }) => (
    <div className="ph">
      <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
      </svg>
      <span>Make it visual{state.phase === "ready" ? ` · ${title}` : ""}</span>
      <span className="sp" />
      {chip && (
        <span className="tp" style={{ "--c": chip.tone } as React.CSSProperties}>
          {chip.text}
        </span>
      )}
      {aiModel && state.phase === "working" && <span className="cap">{aiModel}</span>}
    </div>
  );

  if (state.phase === "working") {
    return (
      <div className="ed-aicard ed-vis ag-cardx" style={{ top, left: 0 }} role="group" aria-label="Make it visual">
        {header()}
        <Working label={`Drawing layouts for ${title}`} />
        <FillBar fraction={null} />
        <div className="k-ai-acts">
          <button type="button" onClick={visual.close}>
            Stop <kbd>esc</kbd>
          </button>
        </div>
      </div>
    );
  }

  if (state.phase === "failed") {
    return (
      <div className="ed-aicard ed-vis ag-cardx" style={{ top, left: 0 }} role="group" aria-label="Make it visual">
        {header({ text: "failed", tone: "var(--bad)" })}
        <ErrorNote>
          {state.message} Nothing changed.
        </ErrorNote>
        <div className="k-ai-acts">
          <button type="button" className="go" onClick={visual.retry}>
            Try again
          </button>
          <button type="button" onClick={visual.close}>
            Close
          </button>
        </div>
      </div>
    );
  }

  const { layouts, reports, rejected, chosen, wide } = state;
  const report = reports[chosen];
  const allShown = rejected.length === 0;
  const chip = allShown
    ? { text: reports.every((one) => one.ok) ? `all ${layouts.length} verified` : `${reports.filter((one) => one.ok).length} of ${layouts.length} verified`, tone: reports.every((one) => one.ok) ? "var(--grn)" : "var(--warn)" }
    : { text: `${layouts.length} of ${layouts.length + rejected.length} shown`, tone: "var(--warn)" };

  const move = (event: KeyboardEvent<HTMLDivElement>, index: number) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      visual.choose(index);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = (index + (event.key === "ArrowDown" ? 1 : layouts.length - 1)) % layouts.length;
      visual.choose(next);
      (event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
    }
  };

  return (
    <div className={`ed-aicard ed-vis ag-cardx${wide ? " wide" : ""}`} style={{ top, left: 0 }} role="group" aria-label="Make it visual">
      {header(chip)}
      <div className="ed-lays" role="radiogroup" aria-label="Layouts">
        {layouts.map((layout, index) => (
          <div
            key={`${layout.name}${index}`}
            className={`ed-lay${index === chosen ? " on" : ""}${reports[index].ok ? "" : " off"}`}
            role="radio"
            aria-checked={index === chosen}
            tabIndex={index === chosen ? 0 : -1}
            onClick={() => visual.choose(index)}
            onKeyDown={(event) => move(event, index)}
          >
            <span className="n">{index + 1}</span>
            <div className="pv ed-mini" aria-hidden="true">
              <Rendered proposed markdown={changedPart(state.asked.original, layout.markdown)} />
            </div>
            <span className="nm">
              {layout.name}
              <small>{layout.note}</small>
            </span>
          </div>
        ))}
      </div>
      {rejected.length > 0 && (
        <p className="sub">
          {rejected.length === 1 ? "One layout was left out" : `${rejected.length} layouts were left out`}: {rejected.map((one) => one.why).join("; ")}. Say “Try again” for another.
        </p>
      )}
      {wide && (
        <div className="pv ed-wide">
          <Rendered proposed markdown={layouts[chosen].markdown} />
        </div>
      )}
      {report.invalid && (
        <ErrorNote tone="warn">
          <span>{report.invalid}</span>
        </ErrorNote>
      )}
      {report.audit.length > 0 && (
        <ErrorNote tone="warn">
          {report.audit.map((finding) => (
            <span key={`${finding.rule}${finding.line}${finding.title}`}>{finding.title}</span>
          ))}
          <span>This layout cannot be used until that is fixed. Pick another, or try again.</span>
        </ErrorNote>
      )}
      {state.stale && (
        <ErrorNote tone="warn">
          <span>The draft changed while the layouts were drawn, so none was applied. Try again to lay out what is there now.</span>
        </ErrorNote>
      )}
      <p className="sub">
        Uses only blocks the renderer already has. {reportLine(report)}.
      </p>
      {(report.meaning.dropped.length > 0 || report.meaning.added.length > 0) && (
        <div className="ed-md" aria-label="Meaning check">
          {report.meaning.added.length > 0 && (
            <>
              <b>Added</b>
              <span>{quotedList(report.meaning.added)}</span>
            </>
          )}
          {report.meaning.dropped.length > 0 && (
            <>
              <b>Dropped</b>
              <span>{quotedList(report.meaning.dropped)}</span>
            </>
          )}
        </div>
      )}
      <div className="k-ai-acts">
        {state.stale ? (
          <button type="button" className="go" onClick={visual.retry}>
            Try again
          </button>
        ) : (
          <button type="button" className="go" disabled={!report.ok} onClick={() => visual.use(chosen)}>
            Use layout {chosen + 1}
          </button>
        )}
        <button type="button" onClick={visual.toggleWide}>
          {wide ? "Back to the list" : "Preview full width"}
        </button>
        {!state.stale && (
          <button type="button" onClick={visual.retry}>
            Try again
          </button>
        )}
        <button type="button" onClick={visual.close}>
          Close
        </button>
      </div>
    </div>
  );
}

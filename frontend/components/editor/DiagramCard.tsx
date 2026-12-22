"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { quoted } from "../../lib/editor/madeUp";
import { lintMermaid } from "../../lib/editor/rustTypes";
import { writePictures, type Picture, type PictureTools } from "../../lib/editor/threePictures";
import { MarkedPicture } from "./MarkedPicture";
import { useInsertDrawing } from "./useInsertAt";
import { useSecondLook, type Look } from "./useSecondLook";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";

/** A picture on offer; `look` is null until the model has been shown it. */
type Offered = { picture: Picture; look: Look | "looking" | null };

type State = { name: "writing"; now: string } | { name: "failed"; problems: string[] } | { name: "done"; offered: Offered[]; chosen: number };

/**
 * Add a diagram for it (board AskDrawing.html, "From a paragraph, you choose between three pictures"): three ways to explain the text,
 * each with the reason to pick it. The model says what is in them, the renderer draws them, what the text does not say is marked, and the
 * model looks at the one it recommends before it is shown. Another one is looked at when it is picked. Nothing is placed until Insert.
 */
export function DiagramCard({ session, source, after, onClose }: { session: EditorSession; source: string; after: number; onClose: () => void }) {
  const { renderer } = session;
  const [state, setState] = useState<State>({ name: "writing", now: "" });
  const [round, setRound] = useState(0);
  const insertAfter = useInsertDrawing(session, after);
  const tools = useMemo<PictureTools>(() => ({ renderer, lint: lintMermaid }), [renderer]);
  const lookOver = useSecondLook(session, tools);
  /** The round on screen, so that a look at a picture of an earlier one is dropped. */
  const current = useRef(0);

  useEffect(() => {
    current.current = round;
    let closed = false;
    const abandoned = () => closed;
    const write = async () => {
      setState({ name: "writing", now: "Finding three ways to draw it" });
      const answer = await writePictures(session.ask, source, tools, abandoned);
      if (closed) return;
      if (!answer.ok) return setState({ name: "failed", problems: answer.problems });
      const [best, ...others] = answer.pictures;
      setState({ name: "writing", now: `Looking at “${best.name}”` });
      const looked = await lookOver(best, source, abandoned);
      if (closed) return;
      setState({ name: "done", chosen: 0, offered: [looked, ...others.map((picture) => ({ picture, look: null }))] });
    };
    write().catch((error) => {
      if (closed) return;
      session.aiFailed(error);
      setState({ name: "failed", problems: [] });
    });
    return () => {
      closed = true;
      current.current = -1;
    };
    // Starts when the card opens and on "Three others".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const patch = (at: number, offered: Offered) => setState((now) => (now.name === "done" ? { ...now, offered: now.offered.map((one, index) => (index === at ? offered : one)) } : now));

  const choose = (at: number) => {
    if (state.name !== "done" || at === state.chosen) return;
    setState({ ...state, chosen: at });
    const { picture, look } = state.offered[at];
    if (look !== null) return;
    const mine = current.current;
    const gone = () => current.current !== mine;
    patch(at, { picture, look: "looking" });
    void lookOver(picture, source, gone).then((looked) => !gone() && patch(at, looked));
  };

  const done = state.name === "done" ? state : null;
  const shown = done?.offered[done.chosen] ?? null;
  return (
    <div className="ag-cardx" role="group" aria-label="Add a diagram">
      <ResultHead title="✦ Diagram" line={state.name === "writing" ? "writing" : shown ? "ready to insert" : "could not be drawn"} finished={state.name === "failed"}>
        {done && done.offered.length > 1 && <span className="tp">{done.offered.length} to pick from</span>}
      </ResultHead>
      {state.name === "writing" && (
        <>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
          <p className="sub" role="status">
            {state.now}
          </p>
        </>
      )}
      {state.name === "failed" && (
        <>
          <div className="issue">{state.problems.length > 0 ? `No picture could be drawn: ${state.problems.join("; ")}. Nothing was changed.` : "The AI did not answer. Nothing was changed."}</div>
          <div className="k-ai-acts">
            <button type="button" onClick={() => setRound((n) => n + 1)}>
              Try again
            </button>
          </div>
        </>
      )}
      {done && shown && (
        <>
          <div className="ag-shapes" role="group" aria-label="Pick a picture">
            {done.offered.map(({ picture }, at) => (
              <div key={picture.kind} className="ag-shape" data-on={at === done.chosen || undefined} data-kind={picture.kind}>
                <MarkedPicture block={picture.block} madeUp={picture.madeUp} />
                <button type="button" aria-pressed={at === done.chosen} onClick={() => choose(at)}>
                  <b>{picture.name}</b>
                  <small>{picture.why}</small>
                </button>
              </div>
            ))}
          </div>
          <PictureChecks picture={shown.picture} look={shown.look} />
          <div className="k-ai-acts">
            <button className="go" type="button" onClick={() => insertAfter(shown.picture.block) && onClose()}>
              Insert it
            </button>
            <button type="button" onClick={() => setRound((n) => n + 1)}>
              Three others
            </button>
            <button type="button" onClick={onClose}>
              Discard
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** What was found out about the chosen picture, each with its dot. */
function PictureChecks({ picture, look }: { picture: Picture; look: Offered["look"] }) {
  const { madeUp, faults, faint, size } = picture;
  return (
    <div className="ag-tbl">
      <CheckRow tone="" title={size} />
      {madeUp.length === 0 ? (
        <CheckRow tone="" title="Every name and number in it is in your text" />
      ) : (
        <CheckRow tone="w" title={`Not in your text: ${quoted(madeUp.map(({ label }) => label))}`} detail="Marked in the picture. Check it, or say it in the text too." />
      )}
      <LookRow look={look} />
      {faults.map(({ message, severity }) => (
        <CheckRow key={message} tone={severity === "error" ? "b" : "w"} title={severity === "error" ? "Needs a fix" : "Check this"} detail={message} />
      ))}
      {faint.length > 0 && <CheckRow tone="w" title="Faint in some themes" detail={`A line or a label has little contrast in ${faint.slice(0, 3).join(", ")}${faint.length > 3 ? " and others" : ""}`} />}
    </div>
  );
}

/** What the model said of its own drawing once it saw it. */
export function LookRow({ look, beside }: { look: Look | "looking" | null; /** What it was held beside, when that was more than the text. */ beside?: string }) {
  if (look === "looking") return <CheckRow tone="i" title="The AI is looking at it" live />;
  switch (look?.name) {
    case "fine":
      return <CheckRow tone="" title={beside ? `The AI held it beside ${beside}` : "The AI looked at it"} detail={beside ? "both say the same" : "nothing a reader would trip over"} live />;
    case "mended":
      return <CheckRow tone="" title={`Put right after ${beside ? `holding it beside ${beside}` : "a look at it"}`} detail={look.found.join(" ")} live />;
    case "found":
      return <CheckRow tone="w" title={beside ? `It may differ from ${beside}` : "The AI saw this in it"} detail={look.found.join(" ")} live />;
    case "not-done":
      return <CheckRow tone="i" title="Not looked at by the AI" detail={look.why} live />;
    default:
      return null;
  }
}

/** One line of the checks: its dot, what it says, and more about it. */
export function CheckRow({ tone, title, detail, live = false }: { tone: "" | "w" | "b" | "i"; title: string; detail?: string; live?: boolean }) {
  return (
    <div className="ag-ln" role={live ? "status" : undefined}>
      <span className={`ag-sv ${tone}`.trim()} aria-hidden="true" />
      <span>
        <b>{title}</b>
        {detail && <small>{detail}</small>}
      </span>
      <span />
    </div>
  );
}

"use client";

import { areaProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { existingLine, placesOf, readSeriesAnswer, reworded, seriesInstruction, seriesMaterial, type SeriesContext, type SeriesLine, type SeriesProposals, type Synonym } from "../../lib/editor/seriesLines";
import { plural } from "../../lib/plural";
import FillBar from "../ui/FillBar";
import { insertBlocks } from "./aiTasks";
import { rewordPart } from "./otherParts";
import { leftOf, ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";

type State = { phase: "asking" } | { phase: "failed"; message: string } | { phase: "read"; proposals: SeriesProposals };
type Settled = "accepted" | "skipped";

const LINE_NAMES = { recap: "recap", next: "next" } as const;

/**
 * Series continuity (board A4, N8): the recap and next lines as diffs, and a thing two parts name differently. Nothing is
 * written until a button is pressed. Another part changes only by its own button, and a published one only in its pending changes.
 */
export function SeriesCard({ session, context }: { session: EditorSession; context: SeriesContext }) {
  const [state, setState] = useState<State>({ phase: "asking" });
  const [settled, setSettled] = useState<Record<string, Settled>>({});
  const [tweaks, setTweaks] = useState<Record<string, string>>({});
  const reported = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const { editor } = session;
    if (!editor) return;
    session.ask(seriesInstruction(), seriesMaterial(session.markdown(), context), { before: "", after: "" }).then(
      (answer) => {
        if (cancelled) return;
        const proposals = readSeriesAnswer(answer, editor.state.doc, context);
        setState(proposals ? { phase: "read", proposals } : { phase: "failed", message: "The answer was not in the shape asked for. Try again." });
      },
      (error) => {
        if (cancelled) return;
        if (!reported.current) {
          reported.current = true;
          session.aiFailed(error);
        }
        setState({ phase: "failed", message: "The assistant could not answer." });
      },
    );
    return () => {
      cancelled = true;
    };
    // Starts once, when the card opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const settle = (key: string, how: Settled) => setSettled((now) => ({ ...now, [key]: how }));
  const changed = () => session.notify({ icon: "!", tone: "var(--warn)", text: "The draft changed since", detail: "ask again to place this" });

  const accept = (line: SeriesLine) => {
    const { editor, renderer } = session;
    const text = (tweaks[line.kind] ?? line.text).trim();
    if (!editor || !text) return;
    if (line.current === null) {
      insertBlocks(session, line.kind === "recap" ? 0 : editor.state.doc.content.size, text);
    } else {
      const found = existingLine(editor.state.doc, line.kind);
      if (!found || found.text !== line.current) return changed();
      editor.chain().focus().insertContentAt({ from: found.from, to: found.to }, renderer.parse(text).content ?? []).run();
    }
    settle(line.kind, "accepted");
  };

  const unify = (synonym: Synonym) => {
    const { editor } = session;
    if (!editor) return;
    const places = placesOf(editor.state.doc, synonym.here);
    if (places.length === 0) return changed();
    // Last first, so an earlier change never moves the later ones; one transaction, so one undo takes all of it back.
    const tr = editor.state.tr;
    for (const place of [...places].reverse()) tr.insertText(reworded(place, synonym.there), place.from, place.to);
    editor.view.dispatch(tr);
    settle(synonym.here, "accepted");
  };

  const unifyThere = async (synonym: Synonym) => {
    const other = context.others.find((part) => part.part === synonym.part);
    if (other && (await rewordPart(session, { slug: other.slug, part: synonym.part, find: synonym.there, with: synonym.here }))) settle(synonym.here, "accepted");
  };

  const tag = (key: string, name: string) => (
    <span className="tp" style={{ "--c": settled[key] === "accepted" ? "var(--grn)" : "var(--vio)" } as CSSProperties}>
      {settled[key] ?? name}
    </span>
  );

  const lineRow = (line: SeriesLine) => {
    const key = line.kind;
    const tweaking = key in tweaks;
    return (
      <div key={key} className={`row${settled[key] ? " done" : ""}`}>
        <div className="top">
          {tag(key, LINE_NAMES[line.kind])}
          <span>{line.kind === "recap" ? `Opens the draft, from part ${context.previous?.part}` : "Closes the draft"}</span>
        </div>
        {tweaking && !settled[key] ? (
          <textarea className="k-inp" rows={3} aria-label={`Edit the ${LINE_NAMES[line.kind]} line`} value={tweaks[key]} onChange={(event) => setTweaks((now) => ({ ...now, [key]: event.target.value }))} {...areaProps("text")} />
        ) : (
          <div className="ch">
            {line.current !== null && <del>{line.current}</del>} <ins>{tweaks[key] ?? line.text}</ins>
          </div>
        )}
        {!settled[key] && (
          <div className="acts">
            <button className="go" type="button" onClick={() => accept(line)}>
              Accept
            </button>
            {!tweaking && (
              <button type="button" onClick={() => setTweaks((now) => ({ ...now, [key]: line.text }))}>
                Tweak
              </button>
            )}
            <button type="button" onClick={() => settle(key, "skipped")}>
              Skip
            </button>
          </div>
        )}
        {settled[key] === "accepted" && <span className="why">⌘Z takes it back</span>}
      </div>
    );
  };

  const proposals = state.phase === "read" ? state.proposals : null;
  const lines = proposals ? [proposals.recap, proposals.next].filter((line): line is SeriesLine => line !== null) : [];
  const keys = [...lines.map((line) => line.kind), ...(proposals?.synonyms ?? []).map((synonym) => synonym.here)];
  const openCount = keys.filter((key) => !settled[key]).length;

  return (
    <div className="ag-cardx" role="group" aria-label="Series continuity" data-tile="series-continuity">
      <ResultHead title="✦ Series continuity" line={proposals ? leftOf(openCount, keys.length, "suggestions") : state.phase === "asking" ? "reading" : "no answer"} finished={state.phase === "failed" || (proposals !== null && openCount === 0)}>
        <span className="cap">
          Part {context.part} of “{context.name}”
        </span>
      </ResultHead>
      {state.phase === "asking" && (
        <>
          <p className="sub" role="status">
            Reading the parts around this one
          </p>
          <FillBar fraction={null} />
        </>
      )}
      {state.phase === "failed" && (
        <p className="sub" role="alert">
          {state.message}
        </p>
      )}
      {proposals && lines.length === 0 && proposals.synonyms.length === 0 && <p className="sub">No recap, next line or second name to offer. Repeats and spellings are listed in Checks.</p>}
      {proposals && (lines.length > 0 || proposals.synonyms.length > 0) && (
        <div className="ag-rv">
          {lines.map(lineRow)}
          {proposals.synonyms.map((synonym) => (
            <div key={synonym.here} className={`row${settled[synonym.here] ? " done" : ""}`}>
              <div className="top">
                {tag(synonym.here, "naming")}
                <span>
                  Part {synonym.part} calls it this · {plural(synonym.places, "place")} here
                </span>
              </div>
              <div className="ch">
                <del>{synonym.here}</del> <ins>{synonym.there}</ins>
              </div>
              {!settled[synonym.here] && (
                <div className="acts">
                  <button className="go" type="button" onClick={() => unify(synonym)}>
                    Unify
                  </button>
                  <button type="button" onClick={() => void unifyThere(synonym)}>
                    Change part {synonym.part}
                  </button>
                  <button type="button" onClick={() => settle(synonym.here, "skipped")}>
                    Skip
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {proposals?.dropped.map((reason) => (
        <p key={reason} className="sub">
          {reason} Left out.
        </p>
      ))}
      <p className="cap">Unify changes this draft. A published part gets a change in its pending changes, never on the page.</p>
    </div>
  );
}

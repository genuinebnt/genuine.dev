"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { runAction } from "../../lib/actions/registry";
import { brokenRows, fixLabel, tableRows, trialWords, type Row } from "../../lib/editor/caseTrial";
import { trackRange, type TrackedRange } from "./extensions/aiSuggestion";
import { caseTrials, type OpenTrial } from "./extensions/caseTrials";
import ErrorNote from "../ui/ErrorNote";
import LineIcon from "../ui/LineIcon";

/** The cases tried on the code blocks of the draft, each card under the block it is about. */
export function CaseCards({ editor }: { editor: Editor | null }) {
  const open = useEditorState({ editor, selector: ({ editor: e }) => (e ? caseTrials(e.state).filter(({ isOpen }) => isOpen) : []) }) ?? [];
  if (!editor) return null;
  return open.map((one) => createPortal(<CaseCard editor={editor} open={one} />, one.slot, one.key));
}

/** The table added to the post, and the results it was made from. */
type Added = { range: TrackedRange; rows: string; note: string | null };

const text = (words: string) => ({ type: "paragraph", content: [{ type: "text", text: words }] });
const line = (cell: "tableHeader" | "tableCell", words: string[]) => ({ type: "tableRow", content: words.map((said) => ({ type: cell, content: [text(said)] })) });
const table = (rows: [string, string][]) => ({ type: "table", content: [line("tableHeader", ["Case", "What happens"]), ...rows.map((row) => line("tableCell", row))] });

/**
 * What happened when each case was put to the block above (board `redesign/DrawingAndMedia.html` section 4). A change that holds is
 * shown as lines in the block itself; nothing is written to the post before "Use this fix" or "Add as a table".
 */
function CaseCard({ editor, open: { pos, trial } }: { editor: Editor; open: OpenTrial }) {
  const state = useSyncExternalStore(trial.subscribe, trial.now, trial.now);
  const [added, setAdded] = useState<Added | null>(null);
  useEffect(() => () => added?.range.release(), [added]);
  const { step, rows, fix } = state;
  const card = useRef<HTMLDivElement>(null);
  // Under a long block the card opens below the fold, and it grows as answers come in. An author who went elsewhere is left there.
  const hasShown = useRef(false);
  useEffect(() => {
    const box = card.current?.getBoundingClientRect();
    if (!box || (hasShown.current && (box.top > innerHeight || box.bottom < 0))) return;
    hasShown.current = true;
    card.current?.scrollIntoView({ block: "nearest" });
  }, [step, fix?.step]);
  const node = editor.state.doc.nodeAt(pos);
  if (!node) return null;

  const isBusy = step === "finding" || step === "trying";
  const isEdited = step === "tried" && node.textContent !== state.code;
  const broken = brokenRows(rows).length;
  const { head, line: under } = trialWords(state);
  const happened = tableRows(rows);
  const said = JSON.stringify(happened);

  const close = () => {
    if (fix) trial.dropFix();
    editor.chain().closeCases(trial).setNodeSelection(pos).focus().run();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    if (fix) trial.dropFix();
    else close();
  };
  const showChange = () => {
    const block = editor.view.nodeDOM(pos);
    if (block instanceof HTMLElement) block.querySelector(".fa-code .ln:is(.add, .del)")?.scrollIntoView({ block: "center" });
  };
  const takeFix = () => {
    if (fix?.step !== "ready") return;
    const { code } = fix;
    runAction("editor.setBlock", { pos, code });
    void trial.again(code, true);
  };
  const putTable = () => {
    const old = added?.range.now();
    const at = old && !old.changed ? { from: old.from, to: old.to } : pos + node.nodeSize;
    const from = typeof at === "number" ? at : at.from;
    // The caret stays where it was: moved into the table, that block's own bar would open over the card's Undo.
    if (!runAction("editor.putIn", { from, to: typeof at === "number" ? at : at.to, content: [table(happened)], stay: true }).ok) return;
    const size = editor.state.doc.nodeAt(from)?.nodeSize ?? 0;
    setAdded({ range: trackRange(editor, { from, to: from + size }), rows: said, note: null });
  };
  const takeBack = () => {
    if (!added) return;
    const { from, to, changed } = added.range.now();
    if (changed) return setAdded({ ...added, note: "It was edited since, so it stays." });
    runAction("editor.putIn", { from, to, content: [], stay: true });
    setAdded(null);
  };

  return (
    <div ref={card} className="ed-cases" role="group" aria-label="Cases tried on this code" onKeyDown={onKeyDown}>
      <div className="ed-cases-h">
        <div aria-live="polite">
          <h4>{head}</h4>
          <p>{isEdited ? "The code changed since these ran. Run them again to see what it does now." : under}</p>
        </div>
        <button type="button" className="ed-cases-x" aria-label="Close" data-tip="Close" onClick={close}>
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5" />
          </svg>
        </button>
      </div>
      {rows.length > 0 && (
        <ul role="list">
          {rows.map((row, index) => (
            <CaseRow key={index} row={row} />
          ))}
        </ul>
      )}
      {fix?.step === "working" && (
        <p className="ed-cases-now" role="status">
          <i className="ic w" aria-hidden="true" />
          {fix.round === 1 ? "Writing a change and running it on what broke" : `That one did not hold. Trying another, ${fix.round} of 3`}
        </p>
      )}
      {fix?.step === "ready" && (
        <p role="status">
          {broken === 1 ? "The one that broke now works" : `The ${broken} that broke now work`} with the change marked in the code above.
        </p>
      )}
      {fix?.step === "failed" && <ErrorNote>{fix.why} Nothing was changed.</ErrorNote>}
      <div className="k-ai-acts">
        {fix?.step === "ready" ? (
          <>
            <button type="button" className="go" onClick={takeFix}>
              Use this fix and try again
            </button>
            <button type="button" onClick={trial.dropFix}>
              Not now
            </button>
            <button type="button" onClick={showChange}>
              Show the change
            </button>
          </>
        ) : fix?.step === "working" ? (
          <button type="button" onClick={trial.dropFix}>
            Stop
          </button>
        ) : step === "failed" ? (
          <button type="button" className="go" onClick={() => void trial.start()}>
            Try again
          </button>
        ) : (
          step !== "finding" && (
            <>
              {!isBusy && !isEdited && broken > 0 && (
                <button type="button" className="go" onClick={() => void trial.findFix()}>
                  {fix ? "Try another fix" : fixLabel(broken)}
                </button>
              )}
              <button type="button" disabled={isBusy || isEdited || happened.length === 0 || added?.rows === said} onClick={putTable}>
                {added && added.rows !== said ? "Update the table" : "Add as a table"}
              </button>
              <button type="button" disabled={isBusy} onClick={() => void trial.again(node.textContent)}>
                Run again
              </button>
            </>
          )
        )}
      </div>
      {added && (
        <div className="ed-cases-added" role="status">
          <span>{added.note ?? "Added below the code"}</span>
          {!added.note && (
            <button type="button" className="k-btn xs ghost" onClick={takeBack}>
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const SIGNS = { returned: ["g", "check", "Works"], refused: ["g", "check", "Works"], broke: ["x", "alert", "Breaks"], not_run: ["", null, "Not run"] } as const;

function CaseRow({ row: { case: one, tried } }: { row: Row }) {
  const [tone, sign, word] = typeof tried === "object" ? SIGNS[tried.outcome] : [tried === "running" ? "w" : "", null, tried === "running" ? "Running" : "Waiting"];
  return (
    <li>
      <i className={`ic ${tone}`} role="img" aria-label={word}>
        {sign && <LineIcon name={sign} size={11} />}
      </i>
      <div>
        {one.name}
        {one.input && <small>{one.input}</small>}
      </div>
      <div className="r">{typeof tried === "object" && tried.says}</div>
    </li>
  );
}

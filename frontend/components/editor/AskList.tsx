"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useState, type CSSProperties, type ReactNode } from "react";
import { MAKE_BLOCK_OPTIONS, makeBlockInstruction } from "../../lib/editor/compose";
import { CODE_EDITS, CONVERT_LANGUAGES, convertInstruction, fixErrorInstruction } from "../../lib/editor/codeActions";
import { linePart } from "../../lib/editor/askCode";
import { asksQuestion } from "../../lib/editor/asksQuestion";
import { addColumnInstruction, BLOCK_ACTION_LABELS } from "../../lib/editor/blockActions";
import { blockAiActions, blockAnswerProblem, blockInstruction, explainQuestion, type BlockAiAction } from "../../lib/editor/blockMenu";
import { describeBlock } from "../../lib/editor/blocks";
import type { SelectionKind } from "../../lib/editor/selectionActions";
import { toolById, toolsFor, type CaretKind } from "../../lib/editor/tools";
import { AI_ACTIONS, type AiAction } from "./FormatStrip";
import { answerAboutSelection, askAboutSelection } from "./askAbout";
import { askForKind } from "./askForKind";
import { requestEdit, requestRewrite } from "./aiTasks";
import { captionImage, runnerErrorAt, sortTable, tableColumns } from "./blockAssist";
import { errorDigest } from "../../lib/runnerReport";
import { useAssistantOn } from "../../lib/agent/available";
import { plural } from "../../lib/plural";
import { focusAskField } from "./drawing/useAskPlace";
import { BlockIcon } from "./BlockIcon";
import { runTool } from "./runTool";
import type { EditorSession } from "./useEditorSession";
import CloseIcon from "../ui/CloseIcon";
import LineIcon from "../ui/LineIcon";

export type AskTarget = {
  from: number;
  to: number;
  inCode: boolean;
  kind: CaretKind;
  /** What is asked about: words, code, an image, a table or a directive block. */
  what: SelectionKind;
  /** A whole block asked about from its bar, rather than a selection in the text. */
  block?: { pos: number };
};

type View = "actions" | "make" | "tools" | "convert" | "error" | "column" | "sort" | "part";

/** The views that are one input and a button. */
const INPUT_VIEWS: View[] = ["error", "column", "part"];

const ICONS: Record<AiAction | "Make a block" | "Tools", ReactNode> = {
  Rewrite: <path d="M3 12.5 12 3.5l1 1-9 9H3z" />,
  Shorten: <path d="M3 8h10M6 5 3 8l3 3" />,
  Expand: <path d="M3 8h10M10 5l3 3-3 3" />,
  "Fix tone": (
    <>
      <circle cx="8" cy="8" r="5" />
      <path d="M6 9.5c.6.6 1.2.9 2 .9s1.4-.3 2-.9" />
    </>
  ),
  "Make a block": (
    <>
      <rect x="2.5" y="3" width="11" height="10" rx="2" />
      <path d="M5 6.5h6M5 9.5h4" />
    </>
  ),
  Tools: <path d="M9.5 2.5a3.5 3.5 0 0 0-3.3 4.7L2.5 11v2.5H5L8.8 9.8A3.5 3.5 0 0 0 13.5 6.5l-2 2-2-.5-.5-2z" />,
};

function RowIcon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * Everything that can be asked about a selection or a whole block: a box to say what to change, and a row for each
 * action its kind has. The phone shows it as a sheet; a block's bar opens it under itself.
 */
export function AskList({ session, selection, onClose, onAsked = onClose }: { session: EditorSession; selection: AskTarget; onClose: () => void; /** Something was asked, and its answer comes up at the block; by default the list just closes. */ onAsked?: () => void }) {
  const { editor, composer } = session;
  const [view, setView] = useState<View>("actions");
  const [question, setQuestion] = useState("");
  /** The action of a directive that asks for one more line. */
  const [asking, setAsking] = useState<BlockAiAction | null>(null);
  const { from, to, what, block } = selection;
  // Rewrites need only a model; anything answered in the assistant's panel needs the assistant switched on too.
  const panelOn = useAssistantOn();

  if (!editor) return null;
  const node = block ? editor.state.doc.nodeAt(block.pos) : null;
  const target = { mode: "replace" as const, from, to };
  const text = editor.state.doc.textBetween(from, to, " ");
  const words = wordsIn(text);
  const sentences = Math.max(1, (text.match(/[.!?]+(\s|$)/g) ?? []).length);
  const paragraph = editor.state.doc.resolve(block?.pos ?? from).index(0) + 1;
  const name = node ? describeBlock(node).name : "";
  /** A callout and an aside are nodes of their own; every other directive names itself. */
  const directive = node?.type.name === "directive" ? String(node.attrs.name ?? "") : (node?.type.name ?? "");
  const close = () => {
    onAsked();
    setView("actions");
    setQuestion("");
  };
  const range = { from, to };
  const format = what === "code" ? "Answer with the new code only, no fence." : "Keep any Markdown in the text. Answer with the new text only.";
  const edit = (spec: { kind: string; instruction: string }) => {
    close();
    void requestEdit(session, spec, from, to).catch(session.aiFailed);
  };
  /** A table or a directive is rewritten whole, and comes back as a diff against the block. */
  const rewriteBlock = (instruction: string, action?: BlockAiAction) => {
    close();
    void composer.run(instruction, target, { keepsWords: true, keptTo: action && ((original, answer) => blockAnswerProblem(action, original, answer)) });
  };
  const ask = () => {
    const asked = question.trim();
    if (!asked) return;
    if (what !== "image" && askForKind(session, range, asked)) return close();
    if (what === "image" || asksQuestion(asked)) {
      close();
      answerAboutSelection(session, what, range, asked, panelOn);
    } else if (what === "directive" || what === "table") rewriteBlock(`${asked}. Change only this block.`);
    else edit({ kind: "Ask", instruction: `${asked}. ${format}` });
  };
  const rewrite = (action: AiAction) => {
    close();
    void requestRewrite(session, action, from, to).catch(session.aiFailed);
  };
  const act = (run: () => void) => () => {
    close();
    run();
  };
  const submitInput = () => {
    if (view === "part" && asking) return rewriteBlock(blockInstruction(directive, asking, question), asking);
    if (!question.trim()) return;
    if (view === "error") edit({ kind: "Fix this error", instruction: fixErrorInstruction(question) });
    else {
      void composer.run(addColumnInstruction(question), target, { keepsWords: true });
      close();
    }
  };
  // Opening the error view fills it with what the runner reported for this block, so the fix is one tap away.
  const openError = () => {
    setQuestion(errorDigest(runnerErrorAt(session, from) ?? ""));
    setView("error");
  };
  const stopLooking = () => {
    if (block) onClose();
    else editor.chain().setTextSelection(to).run();
  };
  const row = (label: string, onClick: () => void, hint?: ReactNode, disabled = false) => (
    <button key={label} type="button" className="row" disabled={disabled} onClick={onClick}>
      <LineIcon name="star" />
      {label}
      {hint && <small>{hint}</small>}
    </button>
  );
  const onward = <LineIcon name="next" size={13} />;
  const more = (label: string, next: View, hint?: string, disabled = false) => row(label, () => setView(next), hint ? <>{hint} {onward}</> : onward, disabled);
  const panelRow = row("Ask about this", act(() => askAboutSelection(session, what, range, "")), panelOn ? "in the panel" : "assistant is off", !panelOn);
  const commonRows = (
    <>
      {row("Suggest", act(() => void session.suggest.run(range)), "three versions")}
      {panelRow}
    </>
  );
  const registryRow = (id: string, label: string, hint?: string) => {
    const tool = toolById(id);
    return tool && row(label, act(() => runTool(session, tool, range)), hint ?? tool.hint);
  };

  const wordRows = (
    <>
      <div className="row hd">Quick actions</div>
      {AI_ACTIONS.map((action) => (
        <button key={action} type="button" className="row" disabled={selection.inCode} onClick={() => rewrite(action)}>
          <RowIcon name={action} />
          {action}
          {action === "Shorten" && <small>{words} words</small>}
        </button>
      ))}
      {commonRows}
      {!block && (
        <button type="button" className="row" onClick={() => setView("make")}>
          <RowIcon name="Make a block" />
          Make a block
          <small>callout, table, steps</small>
        </button>
      )}
      <button type="button" className="row" onClick={() => setView("tools")}>
        <RowIcon name="Tools" />
        Tools
        <small>{toolsFor(selection.kind, true).filter((tool) => !tool.strip).length}</small>
      </button>
    </>
  );

  // The line the cursor is on, for a keyboard and for a block without line numbers to tap.
  const { $from: cursor } = editor.state.selection;
  const inText = what === "code" && cursor.parent.type.name === "codeBlock";
  const codeAt = inText ? cursor.before() : 0;
  const cursorLine = inText ? cursor.parent.textBetween(0, cursor.parentOffset).split("\n").length : null;
  const askLine = () => {
    if (cursorLine === null) return;
    editor.commands.askDrawing(codeAt, linePart(cursorLine).id);
    focusAskField(editor);
  };
  const codeRows = (
    <>
      <div className="row hd">Code</div>
      {cursorLine !== null && row("Ask about this line", act(askLine), `line ${cursorLine}`)}
      {registryRow("explain-code", "Explain")}
      {CODE_EDITS.map((codeEdit) => row(codeEdit.label, () => edit({ kind: codeEdit.label, instruction: codeEdit.instruction })))}
      {registryRow("add-test", "Add a test")}
      {registryRow("state-matrix", "Missing cases", "each one tried")}
      {more("Convert", "convert", "to another language")}
      {row("Fix this error", openError, undefined)}
      {commonRows}
    </>
  );

  const imageRows = (
    <>
      <div className="row hd">Image</div>
      {row(BLOCK_ACTION_LABELS.image[0], act(() => void session.imageAssist.run(from, "alt")))}
      {row(BLOCK_ACTION_LABELS.image[1], act(() => captionImage(session, from)))}
      {row(BLOCK_ACTION_LABELS.image[2], act(() => void session.imageAssist.run(from, "describe")))}
      {panelRow}
    </>
  );

  const tableRows = (
    <>
      <div className="row hd">Table</div>
      {registryRow("table-summary", BLOCK_ACTION_LABELS.table[0])}
      {more(BLOCK_ACTION_LABELS.table[1], "column")}
      {more(BLOCK_ACTION_LABELS.table[2], "sort", undefined, !node || node.childCount < 3)}
      {panelRow}
    </>
  );

  const chooseAction = (action: BlockAiAction) => {
    if (action.id === "improve_inside") return rewriteBlock(blockInstruction(directive, action, ""), action);
    if (action.id === "explain") {
      close();
      return askAboutSelection(session, what, range, explainQuestion(directive));
    }
    setAsking(action);
    setView("part");
  };
  // Turn into and Fix its arguments are the bar's own, so they are not repeated here.
  const directiveRows = (
    <>
      <div className="row hd">Block</div>
      {blockAiActions(directive)
        .filter((action) => action.id !== "turn_into" && action.id !== "fix_args")
        .map((action) => row(action.label, () => chooseAction(action), action.asks ? onward : undefined, action.id === "explain" && !panelOn))}
      {panelRow}
    </>
  );

  const title: Partial<Record<View, string>> = { make: "Make a block", tools: "Tools", convert: "Convert to", error: "Fix this error", column: "Add a column", sort: "Sort by", part: asking?.label };
  const subview = () => {
    if (view === "make")
      return MAKE_BLOCK_OPTIONS.map((option) => (
        <button
          key={option.item.id}
          type="button"
          className="row"
          style={{ "--c": option.item.tone ?? "var(--vio)" } as CSSProperties}
          onClick={() => {
            close();
            void composer.run(makeBlockInstruction(option), target, { keepsWords: true, block: option.directive });
          }}
        >
          <b className="ic">
            <BlockIcon item={option.item} />
          </b>
          {option.item.label}
          <small>{option.item.hint.split(",")[0]}</small>
        </button>
      ));
    if (view === "tools")
      return toolsFor(selection.kind, true)
        .filter((tool) => !tool.strip)
        .map((tool) => row(tool.label, act(() => runTool(session, tool, range)), tool.hint));
    if (view === "convert") return CONVERT_LANGUAGES.map((language) => row(language, () => edit({ kind: `Convert to ${language}`, instruction: convertInstruction(language) })));
    if (view === "sort" && node)
      return tableColumns(node).flatMap((name, column) =>
        (["ascending", "descending"] as const).map((direction) =>
          row(`${name} ${direction === "ascending" ? "↑" : "↓"}`, act(() => void (sortTable(session, from, column, direction) || session.notify({ icon: "check", tone: "var(--dim)", text: "Already in that order" }))), direction === "ascending" ? "A to Z" : "Z to A"),
        ),
      );
    return null;
  };

  return (
    <>
      {view === "actions" ? (
        <>
          <div className="ctx">
            Looking at
            <span className="k-chip">
              {block ? `${name} · ¶ ${paragraph}` : `¶ ${paragraph} · ${plural(sentences, "sentence")}`}
              <button type="button" aria-label="Stop looking at the selection" onClick={stopLooking}>
                <CloseIcon size={14} />
              </button>
            </span>
          </div>
          <div className="in">
            <input {...fieldProps("chat")}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  ask();
                }
              }}
              placeholder="Ask, or say what to change"
              aria-label="Ask about the selection, or say what to change"
            />
            <button type="button" className="go" disabled={!question.trim() || (what === "image" && !panelOn)} onClick={ask}>
              Ask
            </button>
          </div>
          {what === "code" ? codeRows : what === "image" ? imageRows : what === "table" ? tableRows : what === "directive" ? directiveRows : wordRows}
        </>
      ) : (
        <>
          <button type="button" className="row back" onClick={() => setView("actions")}>
            <LineIcon name="previous" /> {title[view]}
          </button>
          {INPUT_VIEWS.includes(view) ? (
            <div className="in">
              <input {...fieldProps("chat")}
                autoFocus
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    submitInput();
                  }
                }}
                placeholder={view === "error" ? "Paste the compiler or runtime error" : view === "part" ? (asking?.asks ?? "") : "What should the new column hold?"}
                aria-label={view === "error" ? "The error to fix" : view === "part" ? (asking?.label ?? "") : "What the new column should hold"}
              />
              <button type="button" className="go" disabled={!question.trim() && asking?.id !== "reorder_parts"} onClick={submitInput}>
                {view === "error" ? "Fix" : view === "part" ? "Ask" : "Add"}
              </button>
            </div>
          ) : (
            subview()
          )}
        </>
      )}
    </>
  );
}

"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MAKE_BLOCK_OPTIONS, makeBlockInstruction } from "../../lib/editor/compose";
import { CODE_EDITS, CONVERT_LANGUAGES, convertInstruction, fixErrorInstruction } from "../../lib/editor/codeActions";
import { addColumnInstruction, BLOCK_ACTION_LABELS, variantsOf } from "../../lib/editor/blockActions";
import type { SelectionKind } from "../../lib/editor/selectionActions";
import { toolById, toolsFor, type CaretKind } from "../../lib/editor/tools";
import { AI_ACTIONS, type AiAction } from "./FormatStrip";
import { askAboutSelection } from "./askAbout";
import { requestEdit, requestRewrite } from "./aiTasks";
import { captionImage, fixDirectiveArguments, runnerErrorAt, setVariant, sortTable, tableColumns } from "./blockAssist";
import { errorDigest } from "../../lib/runnerReport";
import { runTool } from "./runTool";
import type { EditorSession } from "./useEditorSession";

/** The chip sits this far under the last selected line, clear of the system's own Copy / Look Up menu above it. */
const CHIP_GAP = 12;
const CHIP_INSET = 18;

type Selection = { from: number; to: number; inCode: boolean; kind: CaretKind; /** What is selected: words, code, an image, a table or a directive block. */ what: SelectionKind };

type View = "actions" | "make" | "tools" | "convert" | "error" | "column" | "sort" | "variant" | "turn";

/** The views that are one input and a button. */
const INPUT_VIEWS: View[] = ["error", "column"];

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
 * Asking about a selection on a touch screen (board 9, M47): one "✦ Ask about this" chip under the selection, which opens a
 * sheet with the context, a box to say what to change and 48px rows for each action. The long bar of the desktop tooltip
 * would run off a 390px screen and sit under the system's own menu.
 */
export function TouchAsk({
  session,
  column,
  selection,
  sheetOpen,
  onSheet,
}: {
  session: EditorSession;
  column: HTMLElement | null;
  selection: Selection;
  sheetOpen: boolean;
  onSheet: (open: boolean) => void;
}) {
  const { editor, composer } = session;
  const [place, setPlace] = useState<{ top: number } | null>(null);
  const [view, setView] = useState<View>("actions");
  const [question, setQuestion] = useState("");
  const chipRef = useRef<HTMLButtonElement>(null);
  const { from, to } = selection;

  useLayoutEffect(() => {
    if (!editor || !column) return setPlace(null);
    const end = editor.view.coordsAtPos(to);
    setPlace({ top: end.bottom - column.getBoundingClientRect().top + CHIP_GAP });
  }, [editor, column, to]);

  if (!editor) return null;
  const target = { mode: "replace" as const, from, to };
  const text = editor.state.doc.textBetween(from, to, " ");
  const words = wordsIn(text);
  const sentences = Math.max(1, (text.match(/[.!?]+(\s|$)/g) ?? []).length);
  const paragraph = editor.state.doc.resolve(from).index(0) + 1;
  const root = column?.closest<HTMLElement>(".ed-ws") ?? null;
  const close = () => {
    onSheet(false);
    setView("actions");
    setQuestion("");
  };
  const what = selection.what;
  const range = { from, to };
  const node = what === "text" || what === "code" ? null : editor.state.doc.nodeAt(from);
  const format = what === "code" ? "Answer with the new code only, no fence." : "Keep any Markdown in the text. Answer with the new text only.";
  const edit = (spec: { kind: string; instruction: string }) => {
    close();
    void requestEdit(session, spec, from, to).catch(session.aiFailed);
  };
  const ask = () => {
    if (!question.trim()) return;
    edit({ kind: "Ask", instruction: `${question.trim()}. ${format}` });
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
  // The page keeps the selection while a control is pressed; focus leaving the text would clear it on a phone.
  const keepSelection = (event: React.PointerEvent) => event.preventDefault();

  const row = (label: string, onClick: () => void, hint?: string, disabled = false) => (
    <button key={label} type="button" className="row" disabled={disabled} onClick={onClick}>
      <b className="ic">✦</b>
      {label}
      {hint && <small>{hint}</small>}
    </button>
  );
  const more = (label: string, next: View, hint?: string, disabled = false) => row(label, () => setView(next), hint ? `${hint} ›` : "›", disabled);
  const commonRows = (
    <>
      {row("Suggest", act(() => void session.suggest.run(range)), "three versions")}
      {row("Ask about this", act(() => askAboutSelection(session, what, range, "")), "in the panel")}
    </>
  );
  const registryRow = (id: string, label: string) => {
    const tool = toolById(id);
    return tool && row(label, act(() => runTool(session, tool, range)), tool.hint);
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
      <button type="button" className="row" onClick={() => setView("make")}>
        <RowIcon name="Make a block" />
        Make a block
        <small>callout, table, steps</small>
      </button>
      <button type="button" className="row" onClick={() => setView("tools")}>
        <RowIcon name="Tools" />
        Tools
        <small>{toolsFor(selection.kind, true).filter((tool) => !tool.strip).length}</small>
      </button>
    </>
  );

  const codeRows = (
    <>
      <div className="row hd">Code</div>
      {registryRow("explain-code", "Explain")}
      {CODE_EDITS.map((codeEdit) => row(codeEdit.label, () => edit({ kind: codeEdit.label, instruction: codeEdit.instruction })))}
      {registryRow("add-test", "Add a test")}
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
    </>
  );

  const tableRows = (
    <>
      <div className="row hd">Table</div>
      {registryRow("table-summary", BLOCK_ACTION_LABELS.table[0])}
      {more(BLOCK_ACTION_LABELS.table[1], "column")}
      {more(BLOCK_ACTION_LABELS.table[2], "sort", undefined, !node || node.childCount < 3)}
      {more(BLOCK_ACTION_LABELS.table[3], "make")}
    </>
  );

  const directiveRows = (
    <>
      <div className="row hd">Block</div>
      {more(BLOCK_ACTION_LABELS.directive[0], "variant", undefined, !node || variantsOf(node.type.name).length === 0)}
      {more(BLOCK_ACTION_LABELS.directive[1], "make")}
      {row(BLOCK_ACTION_LABELS.directive[2], act(() => fixDirectiveArguments(session, from)))}
    </>
  );

  const title: Partial<Record<View, string>> = { make: "Make a block", tools: "Tools", convert: "Convert to", error: "Fix this error", column: "Add a column", sort: "Sort by", variant: "Change variant" };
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
          <b className="ic">{option.item.icon}</b>
          {option.item.label}
          <small>{option.item.hint.split(",")[0]}</small>
        </button>
      ));
    if (view === "tools")
      return toolsFor(selection.kind, true)
        .filter((tool) => !tool.strip)
        .map((tool) => row(tool.label, act(() => runTool(session, tool, range)), tool.hint));
    if (view === "convert") return CONVERT_LANGUAGES.map((language) => row(language, () => edit({ kind: `Convert to ${language}`, instruction: convertInstruction(language) })));
    if (view === "variant" && node) return variantsOf(node.type.name).map((variant) => row(variant, act(() => setVariant(session, from, variant)), String(node.attrs.variant ?? "") === variant ? "now" : undefined));
    if (view === "sort" && node)
      return tableColumns(node).flatMap((name, column) =>
        (["ascending", "descending"] as const).map((direction) =>
          row(`${name} ${direction === "ascending" ? "↑" : "↓"}`, act(() => void (sortTable(session, from, column, direction) || session.notify({ icon: "✓", tone: "var(--dim)", text: "Already in that order" }))), direction === "ascending" ? "A to Z" : "Z to A"),
        ),
      );
    return null;
  };

  const sheet = (
    <>
      <div className="ed-ssc" onClick={close} />
      <div className="ed-ssh" role="dialog" aria-label="Ask about the selection">
        <div className="grab" />
        {view === "actions" ? (
          <>
            <div className="ctx">
              Looking at
              <span className="k-chip">
                {what === "text" || what === "code" ? `¶ ${paragraph} · ${sentences} sentence${sentences === 1 ? "" : "s"}` : `${what} · ¶ ${paragraph}`}
                <button type="button" aria-label="Stop looking at the selection" onClick={() => editor.chain().setTextSelection(to).run()}>
                  ×
                </button>
              </span>
            </div>
            {(what === "text" || what === "code") && (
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
                <button type="button" className="go" disabled={!question.trim()} onClick={ask}>
                  Ask
                </button>
              </div>
            )}
            {what === "code" ? codeRows : what === "image" ? imageRows : what === "table" ? tableRows : what === "directive" ? directiveRows : wordRows}
          </>
        ) : (
          <>
            <button type="button" className="row back" onClick={() => setView("actions")}>
              ‹ {title[view] ?? "Turn into"}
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
                  placeholder={view === "error" ? "Paste the compiler or runtime error" : "What should the new column hold?"}
                  aria-label={view === "error" ? "The error to fix" : "What the new column should hold"}
                />
                <button type="button" className="go" disabled={!question.trim()} onClick={submitInput}>
                  {view === "error" ? "Fix" : "Add"}
                </button>
              </div>
            ) : (
              subview()
            )}
          </>
        )}
      </div>
    </>
  );

  return (
    <>
      {!sheetOpen && place && (
        <button ref={chipRef} type="button" className="ed-ask" style={{ top: place.top, left: CHIP_INSET }} onPointerDown={keepSelection} onClick={() => onSheet(true)}>
          ✦ Ask about this
        </button>
      )}
      {sheetOpen && root && createPortal(sheet, root)}
    </>
  );
}

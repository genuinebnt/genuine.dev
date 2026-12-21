"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MAKE_BLOCK_OPTIONS, makeBlockInstruction } from "../../lib/editor/compose";
import { toolsFor, type CaretKind } from "../../lib/editor/tools";
import { AI_ACTIONS, type AiAction } from "./FormatStrip";
import { requestRewrite } from "./aiTasks";
import { runTool } from "./runTool";
import type { EditorSession } from "./useEditorSession";

/** The chip sits this far under the last selected line, clear of the system's own Copy / Look Up menu above it. */
const CHIP_GAP = 12;
const CHIP_INSET = 18;

type Selection = { from: number; to: number; inCode: boolean; kind: CaretKind };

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
  const [view, setView] = useState<"actions" | "make" | "tools">("actions");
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
  const ask = () => {
    if (!question.trim()) return;
    void composer.run(question, target);
    close();
  };
  const rewrite = (action: AiAction) => {
    close();
    void requestRewrite(session, action, from, to).catch(session.aiFailed);
  };
  // The page keeps the selection while a control is pressed; focus leaving the text would clear it on a phone.
  const keepSelection = (event: React.PointerEvent) => event.preventDefault();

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
                ¶ {paragraph} · {sentences} sentence{sentences === 1 ? "" : "s"}
                <button type="button" aria-label="Stop looking at the selection" onClick={() => editor.chain().setTextSelection(to).run()}>
                  ×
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
              <button type="button" className="go" disabled={!question.trim()} onClick={ask}>
                Ask
              </button>
            </div>
            <div className="row hd">Quick actions</div>
            {AI_ACTIONS.map((action) => (
              <button key={action} type="button" className="row" disabled={selection.inCode} onClick={() => rewrite(action)}>
                <RowIcon name={action} />
                {action}
                {action === "Shorten" && <small>{words} words</small>}
              </button>
            ))}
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
        ) : (
          <>
            <button type="button" className="row back" onClick={() => setView("actions")}>
              ‹ {view === "make" ? "Make a block" : "Tools"}
            </button>
            {view === "make"
              ? MAKE_BLOCK_OPTIONS.map((option) => (
                  <button
                    key={option.item.id}
                    type="button"
                    className="row"
                    style={{ "--c": option.item.tone ?? "var(--vio)" } as CSSProperties}
                    onClick={() => {
                      close();
                      void composer.run(makeBlockInstruction(option), target, { keepsWords: true });
                    }}
                  >
                    <b className="ic">{option.item.icon}</b>
                    {option.item.label}
                    <small>{option.item.hint.split(",")[0]}</small>
                  </button>
                ))
              : toolsFor(selection.kind, true).filter((tool) => !tool.strip).map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    className="row"
                    onClick={() => {
                      close();
                      runTool(session, tool);
                    }}
                  >
                    <b className="ic">✦</b>
                    {tool.label}
                    <small>{tool.hint}</small>
                  </button>
                ))}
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

"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useEditorState } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { AI_ACTIONS } from "./FormatStrip";
import { requestRewrite } from "./aiTasks";
import { MAKE_BLOCK_OPTIONS, makeBlockInstruction } from "../../lib/editor/compose";
import { caretKind } from "../../lib/editor/composeTargets";
import { toolsFor } from "../../lib/editor/tools";
import { runTool } from "./runTool";
import { TouchAsk } from "./TouchAsk";
import { usePhoneEditor } from "./usePhoneEditor";
import type { EditorSession } from "./useEditorSession";

const GAP = 10;

/**
 * The tooltip that floats above a text selection (Agent board, "Editor · selection tooltip and block
 * composer"): Ask, the strip's four rewrites, Make block, and the Tools the registry has for what is selected (board "Editor assistant tools"). It only appears once the mouse is up, while
 * the editor has the focus, and never while the assistant already has a card open.
 */
export function SelectionTooltip({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const { editor, aiModel, composer } = session;
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState<"bar" | "ask" | "make" | "tools">("bar");
  const [question, setQuestion] = useState("");
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const phone = usePhoneEditor();

  const selection = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const { from, to, empty } = e.state.selection;
      // A selected diagram, table cell range or other block has its own toolbar; the words tooltip would sit on top of it.
      if (!(e.state.selection instanceof TextSelection)) return null;
      const inCode = e.isActive("codeBlock");
      return empty ? null : { from, to, inCode, focused: e.isFocused, kind: caretKind(e.state.doc, from) };
    },
  });

  useEffect(() => {
    const dom = editor?.view.dom;
    if (!dom) return;
    const down = () => setDragging(true);
    const up = () => setDragging(false);
    dom.addEventListener("mousedown", down);
    window.addEventListener("mouseup", up);
    // A finger dragging a selection handle is the same as a held mouse button.
    dom.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchend", up);
    window.addEventListener("touchcancel", up);
    return () => {
      dom.removeEventListener("mousedown", down);
      window.removeEventListener("mouseup", up);
      dom.removeEventListener("touchstart", down);
      window.removeEventListener("touchend", up);
      window.removeEventListener("touchcancel", up);
    };
  }, [editor]);

  const open = Boolean(selection) && !dragging && composer.state.phase === "idle" && Boolean(aiModel) && (selection?.focused || mode !== "bar");

  // A new selection starts from the bar again.
  const from = selection?.from;
  const to = selection?.to;
  useEffect(() => {
    setMode("bar");
    setQuestion("");
  }, [from, to]);

  // The bar is drawn hidden first so its real size, which wraps on a phone, decides where it goes.
  useLayoutEffect(() => {
    if (!open || !editor || !column || from === undefined || to === undefined) return setPlace(null);
    const bar = barRef.current;
    if (!bar) return;
    const start = editor.view.coordsAtPos(from);
    const columnBox = column.getBoundingClientRect();
    const left = Math.min(Math.max(start.left - columnBox.left, 0), Math.max(columnBox.width - bar.offsetWidth, 0));
    setPlace({ top: start.top - columnBox.top - bar.offsetHeight - GAP, left });
  }, [open, editor, column, from, to, mode]);

  if (!open || !editor || !selection) return null;
  if (phone) return <TouchAsk session={session} column={column} selection={selection} sheetOpen={mode === "ask"} onSheet={(on) => setMode(on ? "ask" : "bar")} />;

  const target = { mode: "replace" as const, from: selection.from, to: selection.to };
  const ask = () => {
    if (!question.trim()) return;
    void composer.run(question, target);
  };
  const keepSelection = (event: React.MouseEvent) => event.preventDefault();

  return (
    <div
      ref={barRef}
      className={`ag-tip${mode === "ask" ? " ask" : ""}`}
      style={{ position: "absolute", zIndex: 7, top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? "visible" : "hidden" } as CSSProperties}
      role="toolbar"
      aria-label="Assistant actions for the selection"
      onMouseDown={mode === "ask" ? undefined : keepSelection}
    >
      {mode === "ask" ? (
        <>
          <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
          </svg>
          <input
            autoFocus
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Tell it what to change…"
            aria-label="Tell the assistant what to do with the selection"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                ask();
              } else if (event.key === "Escape") {
                event.preventDefault();
                setMode("bar");
                editor.commands.focus();
              }
            }}
          />
          <kbd>↵</kbd>
          <kbd>esc</kbd>
        </>
      ) : (
        <>
          <button type="button" className="ai" onClick={() => setMode("ask")}>
            <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
            </svg>
            Ask
          </button>
          <i className="vr" />
          {AI_ACTIONS.map((action) => (
            <button key={action} type="button" disabled={selection.inCode} onClick={() => void requestRewrite(session, action, selection.from, selection.to).catch(session.aiFailed)}>
              {action}
            </button>
          ))}
          <i className="vr" />
          <button type="button" className={mode === "make" ? "on" : undefined} aria-haspopup="menu" aria-expanded={mode === "make"} onClick={() => setMode(mode === "make" ? "bar" : "make")}>
            Make block ▾
          </button>
          <button type="button" className={mode === "tools" ? "on" : undefined} aria-haspopup="menu" aria-expanded={mode === "tools"} onClick={() => setMode(mode === "tools" ? "bar" : "tools")}>
            Tools ▾
          </button>
        </>
      )}
      {mode === "tools" && (
        <div className="ag-menu mk" role="menu" aria-label="Tools for this selection">
          {toolsFor(selection.kind, true).filter((tool) => !tool.strip).map((tool, index, list) => (
            <div key={tool.id}>
              {(index === 0 || list[index - 1].group !== tool.group) && <div className="mg">{tool.group}</div>}
              <button
                type="button"
                role="menuitem"
                className="mi"
                onClick={() => {
                  setMode("bar");
                  runTool(session, tool);
                }}
              >
                <i>✦</i>
                <span>{tool.label}</span>
                <small>{tool.hint}</small>
              </button>
            </div>
          ))}
        </div>
      )}
      {mode === "make" && (
        <div className="ag-menu mk" role="menu" aria-label="Make the selection a block">
          {MAKE_BLOCK_OPTIONS.map((option, index) => (
            <div key={option.item.id}>
              {(index === 0 || MAKE_BLOCK_OPTIONS[index - 1].item.group !== option.item.group) && <div className="mg">{option.item.group}</div>}
              <button type="button" role="menuitem" className="mi" onClick={() => void composer.run(makeBlockInstruction(option), target)}>
                <i style={{ "--c": option.item.tone ?? "var(--vio)" } as CSSProperties}>{option.item.icon}</i>
                <span>{option.item.label}</span>
                <small>{option.item.hint.split(",")[0]}</small>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

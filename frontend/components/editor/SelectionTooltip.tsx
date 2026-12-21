"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useEditorState } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { editSpecFor, requestEdit, requestRewrite } from "./aiTasks";
import { MAKE_BLOCK_OPTIONS, makeBlockInstruction } from "../../lib/editor/compose";
import { caretKind } from "../../lib/editor/composeTargets";
import { toolsFor } from "../../lib/editor/tools";
import { AI_ACTIONS } from "./FormatStrip";
import { runTool } from "./runTool";
import { attachSelection } from "../../lib/agent/attached";
import { openAssistant } from "../../lib/agent/dock";
import { locateQuote } from "../../lib/editor/rewriteTargets";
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
  const { editor, aiModel, composer, suggest } = session;
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState<"bar" | "ask" | "about" | "make" | "tools">("bar");
  const [question, setQuestion] = useState("");
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  // ⌘I opens the bar from the keyboard; while it is open the focus is inside it, not in the text.
  const [pinned, setPinned] = useState(false);
  // Esc closes the bar for this selection; a new selection brings it back.
  const [hidden, setHidden] = useState(false);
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

  const open = Boolean(selection) && !dragging && composer.state.phase === "idle" && suggest.state.phase === "idle" && Boolean(aiModel) && !hidden && (selection?.focused || mode !== "bar" || pinned);

  // A new selection starts from the bar again.
  const from = selection?.from;
  const to = selection?.to;
  useEffect(() => {
    setMode("bar");
    setQuestion("");
    setPinned(false);
    setHidden(false);
  }, [from, to]);

  // ⌘I over a selection takes the focus into the bar. Capturing at the window beats the editor's own ⌘I (italic), which
  // stays on the strip's button and on `*text*`; with no selection, or no assistant, the key is left alone.
  const hasSelection = Boolean(selection);
  useEffect(() => {
    if (!editor || !hasSelection || !aiModel || phone) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "i" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
      if (!editor.isFocused && !barRef.current?.contains(document.activeElement)) return;
      event.preventDefault();
      event.stopPropagation();
      setMode("bar");
      setPinned(true);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [editor, hasSelection, aiModel, phone]);

  // The first action takes the focus when the bar was opened from the keyboard.
  useEffect(() => {
    if (!pinned || !place) return;
    const first = barRef.current?.querySelector<HTMLElement>("button:not(:disabled)");
    if (first && !barRef.current?.contains(document.activeElement)) first.focus();
  }, [pinned, place]);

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
    void requestEdit(session, { kind: "Ask", instruction: `${question.trim()}. Keep any Markdown in the text. Answer with the new text only.` }, selection.from, selection.to).catch(session.aiFailed);
  };
  // Asking about the selection keeps the words in the assistant panel and sends them with each question (S3); an edit it proposes comes back as a block diff.
  const askAbout = (asked: string) => {
    const quote = editor.state.doc.textBetween(selection.from, selection.to, "\n");
    const at = { from: selection.from, to: selection.to };
    const sentences = Math.max(1, (quote.match(/[.!?]+(\s|$)/g) ?? []).length);
    attachSelection({
      quote,
      label: `¶ ${editor.state.doc.resolve(selection.from).index(0) + 1} · ${sentences} sentence${sentences === 1 ? "" : "s"}`,
      document: session.fields.title,
      suggestFix: (answer) => {
        const found = locateQuote(editor.state.doc, quote, at);
        if (!found) return session.notify({ icon: "!", tone: "var(--warn)", text: "The text moved or changed", detail: "select it again to ask for the fix" });
        void requestEdit(session, { kind: "Fix", instruction: `An assistant said this about the text: """${answer.slice(0, 2000)}""". Change the text so that is fixed, keeping everything else. Keep any Markdown in it. Answer with the new text only.` }, found.from, found.to).catch(session.aiFailed);
      },
    });
    openAssistant(asked.trim() ? { prompt: asked.trim() } : { draft: "" });
    setMode("bar");
    setHidden(true);
  };
  const keepSelection = (event: React.MouseEvent) => event.preventDefault();
  const closeBar = () => {
    setPinned(false);
    setHidden(true);
    setMode("bar");
    editor.commands.focus();
  };
  // Tab and Shift+Tab go round the actions; Esc gives the focus back to the text with the selection kept.
  const onBarKey = (event: React.KeyboardEvent) => {
    if (event.key === "Escape" && mode !== "ask") {
      event.preventDefault();
      event.stopPropagation();
      if (mode === "bar") closeBar();
      else setMode("bar");
    } else if (event.key === "Tab" && mode !== "ask") {
      const buttons = Array.from(barRef.current?.querySelectorAll<HTMLElement>(":scope > button:not(:disabled), :scope > .ag-menu button") ?? []);
      const at = buttons.indexOf(document.activeElement as HTMLElement);
      if (at < 0 || buttons.length === 0) return;
      event.preventDefault();
      buttons[(at + (event.shiftKey ? buttons.length - 1 : 1)) % buttons.length].focus();
    }
  };

  return (
    <div
      ref={barRef}
      className={`ag-tip${mode === "ask" || mode === "about" ? " ask" : ""}`}
      style={{ position: "absolute", zIndex: 7, top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? "visible" : "hidden" } as CSSProperties}
      role="toolbar"
      aria-label="Assistant actions for the selection"
      onMouseDown={mode === "ask" || mode === "about" ? undefined : keepSelection}
      onKeyDown={onBarKey}
    >
      {mode === "ask" || mode === "about" ? (
        <>
          <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
          </svg>
          <input {...fieldProps("chat")}
            autoFocus
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder={mode === "about" ? "Ask about this, without changing it…" : "Tell it what to change…"}
            aria-label={mode === "about" ? "Ask the assistant about the selection" : "Tell the assistant what to do with the selection"}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                if (mode === "about") askAbout(question);
                else ask();
              } else if (event.key === "Escape") {
                event.preventDefault();
                closeBar();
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
          <button type="button" onClick={() => void suggest.run({ from: selection.from, to: selection.to })}>
            Suggest
          </button>
          <button type="button" onClick={() => setMode("about")}>
            Ask about this
          </button>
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
              <button type="button" role="menuitem" className="mi" onClick={() => void composer.run(makeBlockInstruction(option), target, { keepsWords: true })}>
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

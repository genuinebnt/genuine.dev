"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useEditorState } from "@tiptap/react";
import { AI_ACTIONS } from "./FormatStrip";
import { requestEdit, requestRewrite } from "./aiTasks";
import { BlockActions, type BlockMode } from "./BlockActions";
import { addColumnInstruction } from "../../lib/editor/blockActions";
import { MAKE_BLOCK_OPTIONS, makeBlockInstruction } from "../../lib/editor/compose";
import { CODE_EDITS, CONVERT_LANGUAGES, convertInstruction, fixErrorInstruction } from "../../lib/editor/codeActions";
import { blockRangeAt, caretKind } from "../../lib/editor/composeTargets";
import { locateQuote } from "../../lib/editor/rewriteTargets";
import { runnableIndex, selectionInfo, type SelectionKind } from "../../lib/editor/selectionActions";
import { lastFailure } from "../../lib/runnerReport";
import { toolById, toolsFor } from "../../lib/editor/tools";
import { attachSelection } from "../../lib/agent/attached";
import { openAssistant } from "../../lib/agent/dock";
import { runTool } from "./runTool";
import { TouchAsk } from "./TouchAsk";
import { usePhoneEditor } from "./usePhoneEditor";
import type { EditorSession } from "./useEditorSession";

const GAP = 10;

type Mode = "bar" | "ask" | "about" | "error" | "make" | "tools" | "convert" | BlockMode;
/** The modes whose bar is one input row. */
const INPUT_MODES: Mode[] = ["ask", "about", "error", "column"];

const INPUT_PLACEHOLDER: Partial<Record<Mode, string>> = {
  about: "Ask about this, without changing it…",
  error: "Paste the compiler or runtime error",
  column: "What should the new column hold?",
};
const INPUT_LABEL: Partial<Record<Mode, string>> = {
  about: "Ask the assistant about the selection",
  error: "The error to fix",
  column: "What the new column should hold",
};

const Spark = () => (
  <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
  </svg>
);

/** The words the quote of "Ask about this" is labelled with: "¶ 4 · 2 sentences". */
function quoteLabel(paragraph: number, quote: string): string {
  const sentences = Math.max(1, (quote.match(/[.!?]+(\s|$)/g) ?? []).length);
  return `¶ ${paragraph} · ${sentences} sentence${sentences === 1 ? "" : "s"}`;
}

/** The last lines of an error, where the cause is, for the "Fix this error" box. */
const errorTail = (error: string) => error.trim().split("\n").slice(-4).join("\n");

/**
 * The tooltip that floats over a selection (Agent board "Editor · selection tooltip and block composer", EditorAssist
 * "select anything"). What it offers follows what is selected: words get Ask, the strip's four rewrites, Suggest, Ask about
 * this, Make block and Tools; code gets Explain, Add comments, Add a test, Tighten, Convert and Fix this error. It only
 * appears once the mouse is up, while the editor has the focus, and never while the assistant already has a card open.
 * ⌘I opens it from the keyboard.
 */
export function SelectionTooltip({ session, column }: { session: EditorSession; column: HTMLElement | null }) {
  const { editor, aiModel, composer, suggest } = session;
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState<Mode>("bar");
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
      const info = selectionInfo(e.state.doc, e.state.selection);
      return info && { ...info, focused: e.isFocused, place: caretKind(e.state.doc, info.from) };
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

  const open = Boolean(selection) && !dragging && composer.state.phase === "idle" && suggest.state.phase === "idle" && session.imageAssist.state.phase === "idle" && Boolean(aiModel) && !hidden && (selection?.focused || mode !== "bar" || pinned);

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

  // The error the sandbox last reported for the code block the selection is in, when it is one the reader can run.
  const kindNow = selection?.kind;
  const reportAt = (pos: number) => {
    if (!editor) return null;
    const block = blockRangeAt(editor.state.doc, pos);
    const node = block && editor.state.doc.nodeAt(block.from);
    const index = block ? runnableIndex(editor.state.doc, block.from) : null;
    return node && index !== null ? lastFailure(session.initial.slug, index, node.textContent) : null;
  };
  const report = kindNow === "code" && from !== undefined ? reportAt(from) : null;

  // Opening the error box fills it with what the runner reported, so the fix is one key away.
  const reported = report?.error;
  useEffect(() => {
    if (mode === "error" && reported) setQuestion(errorTail(reported));
  }, [mode, reported]);

  if (!open || !editor || !selection) return null;
  if (phone) {
    const touch = { from: selection.from, to: selection.to, inCode: selection.kind === "code", kind: selection.place };
    return <TouchAsk session={session} column={column} selection={touch} sheetOpen={mode === "ask"} onSheet={(on) => setMode(on ? "ask" : "bar")} />;
  }

  const kind: SelectionKind = selection.kind;
  const range = { from: selection.from, to: selection.to };
  const target = { mode: "replace" as const, ...range };
  const edit = (spec: { kind: string; instruction: string }) => void requestEdit(session, spec, range.from, range.to).catch(session.aiFailed);
  const ask = () => {
    if (!question.trim()) return;
    const format = kind === "code" ? "Answer with the new code only, no fence." : "Keep any Markdown in the text. Answer with the new text only.";
    edit({ kind: "Ask", instruction: `${question.trim()}. ${format}` });
  };
  // Asking about the selection keeps the words in the assistant panel and sends them with each question (S3); an edit it proposes comes back as a block diff.
  const askAbout = (asked: string) => {
    const quote = editor.state.doc.textBetween(range.from, range.to, "\n");
    attachSelection({
      quote,
      label: quoteLabel(editor.state.doc.resolve(range.from).index(0) + 1, quote),
      document: session.fields.title,
      suggestFix: (answer) => {
        const found = locateQuote(editor.state.doc, quote, range);
        if (!found) return session.notify({ icon: "!", tone: "var(--warn)", text: "The text moved or changed", detail: "select it again to ask for the fix" });
        const format = kind === "code" ? "Answer with the new code only, no fence." : "Keep any Markdown in it. Answer with the new text only.";
        void requestEdit(session, { kind: "Fix", instruction: `An assistant said this about the text: """${answer.slice(0, 2000)}""". Change the text so that is fixed, keeping everything else. ${format}` }, found.from, found.to).catch(session.aiFailed);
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
  const submit = () => {
    if (mode === "about") askAbout(question);
    else if (mode === "error") {
      if (question.trim()) edit({ kind: "Fix this error", instruction: fixErrorInstruction(question) });
    } else if (mode === "column") {
      if (!question.trim()) return;
      void composer.run(addColumnInstruction(question), target, { keepsWords: true });
      setMode("bar");
    } else ask();
  };
  // Tab and Shift+Tab go round the actions; Esc gives the focus back to the text with the selection kept.
  const onBarKey = (event: React.KeyboardEvent) => {
    if (INPUT_MODES.includes(mode)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (mode === "bar") closeBar();
      else setMode("bar");
    } else if (event.key === "Tab") {
      const buttons = Array.from(barRef.current?.querySelectorAll<HTMLElement>(":scope > button:not(:disabled), :scope > .ag-menu button") ?? []);
      const at = buttons.indexOf(document.activeElement as HTMLElement);
      if (at < 0 || buttons.length === 0) return;
      event.preventDefault();
      buttons[(at + (event.shiftKey ? buttons.length - 1 : 1)) % buttons.length].focus();
    }
  };
  const toggle = (next: Mode) => setMode(mode === next ? "bar" : next);
  const menuButton = (id: Mode, label: string) => (
    <button type="button" className={mode === id ? "on" : undefined} aria-haspopup="menu" aria-expanded={mode === id} onClick={() => toggle(id)}>
      {label} ▾
    </button>
  );
  const commonButtons = (
    <>
      <button type="button" onClick={() => void suggest.run(range)}>
        Suggest
      </button>
      <button type="button" onClick={() => setMode("about")}>
        Ask about this
      </button>
    </>
  );
  const codeEditButton = (id: string) => {
    const codeEdit = CODE_EDITS.find((entry) => entry.id === id);
    return codeEdit ? (
      <button key={id} type="button" onClick={() => edit({ kind: codeEdit.label, instruction: codeEdit.instruction })}>
        {codeEdit.label}
      </button>
    ) : null;
  };
  const registryButton = (id: string, label: string) => {
    const tool = toolById(id);
    return tool ? (
      <button key={id} type="button" onClick={() => runTool(session, tool, range)}>
        {label}
      </button>
    ) : null;
  };

  return (
    <div
      ref={barRef}
      className={`ag-tip${INPUT_MODES.includes(mode) ? " ask" : ""}`}
      style={{ position: "absolute", zIndex: 7, top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? "visible" : "hidden" } as CSSProperties}
      role="toolbar"
      aria-label="Assistant actions for the selection"
      onMouseDown={INPUT_MODES.includes(mode) ? undefined : keepSelection}
      onKeyDown={onBarKey}
    >
      {INPUT_MODES.includes(mode) ? (
        <>
          <Spark />
          <input {...fieldProps("chat")}
            autoFocus
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder={INPUT_PLACEHOLDER[mode] ?? "Tell it what to change…"}
            aria-label={INPUT_LABEL[mode] ?? "Tell the assistant what to do with the selection"}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !(mode === "error" && event.shiftKey)) {
                event.preventDefault();
                submit();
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
          {kind !== "image" && kind !== "table" && kind !== "directive" && (
            <>
              <button type="button" className="ai" onClick={() => setMode("ask")}>
                <Spark />
                Ask
              </button>
              <i className="vr" />
            </>
          )}
          {kind === "image" || kind === "table" || kind === "directive" ? (
            <BlockActions session={session} kind={kind} range={range} mode={mode} toggle={(next) => toggle(next)} close={() => setMode("bar")} openInput={(next) => setMode(next)} />
          ) : kind === "code" ? (
            <>
              {registryButton("explain-code", "Explain")}
              {codeEditButton("add-comments")}
              {registryButton("add-test", "Add a test")}
              {codeEditButton("tighten-code")}
              {menuButton("convert", "Convert")}
              <button type="button" className={report ? "on" : undefined} onClick={() => setMode("error")}>
                Fix this error
              </button>
              <i className="vr" />
              {commonButtons}
            </>
          ) : (
            <>
              {AI_ACTIONS.map((action) => (
                <button key={action} type="button" onClick={() => void requestRewrite(session, action, range.from, range.to).catch(session.aiFailed)}>
                  {action}
                </button>
              ))}
              <i className="vr" />
              {commonButtons}
              <i className="vr" />
              {menuButton("make", "Make block")}
              {menuButton("tools", "Tools")}
            </>
          )}
        </>
      )}
      {mode === "tools" && (
        <div className="ag-menu mk" role="menu" aria-label="Tools for this selection">
          {toolsFor(selection.place, true).map((tool, index, list) => (
            <div key={tool.id}>
              {(index === 0 || list[index - 1].group !== tool.group) && <div className="mg">{tool.group}</div>}
              <button
                type="button"
                role="menuitem"
                className="mi"
                onClick={() => {
                  setMode("bar");
                  runTool(session, tool, range);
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
      {mode === "convert" && (
        <div className="ag-menu mk" role="menu" aria-label="Convert the code to another language">
          {CONVERT_LANGUAGES.map((language) => (
            <button
              key={language}
              type="button"
              role="menuitem"
              className="mi"
              onClick={() => {
                setMode("bar");
                edit({ kind: `Convert to ${language}`, instruction: convertInstruction(language) });
              }}
            >
              <i>✦</i>
              <span>{language}</span>
              <small />
            </button>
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

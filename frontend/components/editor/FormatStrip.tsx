"use client";

import { useState, type CSSProperties, type MouseEvent } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { INSERT_ITEMS } from "../../lib/editor/blocks";
import { STRIP_TOOLS } from "../../lib/editor/tools";
import { Popover } from "./Popover";
import type { EditorSession } from "./useEditorSession";

/** A strip tool's label, which the rewrite card shows as what produced the change. */
export type AiAction = string;
/** A press leaves the cursor in the text, so ⌘↵ and typing still go to the draft. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

export const AI_ACTIONS: AiAction[] = STRIP_TOOLS.map((tool) => tool.label);

const STYLES = [
  { id: "paragraph", label: "Paragraph", keys: "⌘⌥0" },
  { id: "h1", label: "Heading 1", keys: "⌘⌥1" },
  { id: "h2", label: "Heading 2", keys: "⌘⌥2" },
  { id: "h3", label: "Heading 3", keys: "⌘⌥3" },
  { id: "quote", label: "Quote", keys: "⌘⇧B" },
  { id: "code", label: "Code block", keys: "⌘⌥C" },
] as const;

type StyleId = (typeof STYLES)[number]["id"];

const Chevron = () => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="m3 4.5 3 3 3-3" />
  </svg>
);

/** `[[` with nothing selected (the picker opens); a selection becomes a wikilink to its slug. */
function toggleWikilink(editor: Editor) {
  const { from, to, empty } = editor.state.selection;
  if (empty) {
    editor.chain().focus().insertContent("[[").run();
    return;
  }
  const target = editor.state.doc.textBetween(from, to).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  editor.chain().focus().toggleMark("wikilink", { target }).run();
}

/**
 * The formatting strip: history, block style, marks, lists, the common blocks, media, the full
 * Insert menu, and the AI actions for the selection (Editor board, `.tstrip`).
 */
export function FormatStrip({
  session,
  onInsertMarkdown,
  onInsertMenu,
  onImage,
  onLink,
  onAi,
}: {
  session: EditorSession;
  onInsertMarkdown: (source: string) => void;
  onInsertMenu: (anchor: HTMLElement) => void;
  onImage: (mode: "upload" | "library") => void;
  onLink: (anchor: HTMLElement) => void;
  onAi: (action: AiAction) => void;
}) {
  const { editor, grammarOn, toggleGrammar, grammarIssues, layout, aiModel, aiReason } = session;
  const [styleMenu, setStyleMenu] = useState<HTMLElement | null>(null);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const style: StyleId = e.isActive("heading", { level: 1 })
        ? "h1"
        : e.isActive("heading", { level: 2 })
          ? "h2"
          : e.isActive("heading", { level: 3 })
            ? "h3"
            : e.isActive("blockquote")
              ? "quote"
              : e.isActive("codeBlock")
                ? "code"
                : "paragraph";
      return {
        style,
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        strike: e.isActive("strike"),
        code: e.isActive("code"),
        link: e.isActive("link"),
        wikilink: e.isActive("wikilink"),
        bullets: e.isActive("bulletList"),
        tasks: e.isActive("taskList"),
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
        selection: !e.state.selection.empty,
      };
    },
  });
  if (!editor || !state) return null;
  // Formatting acts on the visual document; in the Markdown view you type the syntax.
  const off = layout.view === "markdown";

  const toggleStyleMenu = (button: HTMLElement) => setStyleMenu((open) => (open ? null : button));

  const applyStyle = (id: StyleId) => {
    const chain = editor.chain().focus();
    if (id === "paragraph") chain.setParagraph().run();
    else if (id === "quote") chain.toggleBlockquote().run();
    else if (id === "code") chain.toggleCodeBlock().run();
    else chain.setHeading({ level: Number(id.slice(1)) as 1 | 2 | 3 }).run();
    setStyleMenu(null);
  };

  const grammarColour = !grammarOn ? "var(--dim)" : grammarIssues ? "var(--warn)" : "var(--grn)";
  const callout = INSERT_ITEMS.find((item) => item.id === "callout");
  const aside = INSERT_ITEMS.find((item) => item.id === "aside");
  const code = INSERT_ITEMS.find((item) => item.id === "code");
  const source = (item: typeof callout) => (item?.insert.kind === "markdown" ? item.insert.source : "");

  return (
    <div className="tstrip" role="toolbar" aria-label="Formatting" onMouseDown={keepFocus}>
      <button type="button" aria-label="Undo" disabled={off || !state.canUndo} onClick={() => editor.chain().focus().undo().run()}>
        ↩
      </button>
      <button type="button" aria-label="Redo" disabled={off || !state.canRedo} onClick={() => editor.chain().focus().redo().run()}>
        ↪
      </button>
      <i />
      <span className="ed-menu">
        <button type="button" disabled={off} style={{ minWidth: 110, justifyContent: "space-between" }} onClick={(event) => toggleStyleMenu(event.currentTarget)} aria-haspopup="menu" aria-expanded="false">
          {STYLES.find((s) => s.id === state.style)?.label}
          <Chevron />
        </button>
      </span>
      {styleMenu && (
        <Popover anchor={styleMenu} onClose={() => setStyleMenu(null)} className="ed-list" menu="Block style">
          {STYLES.map((style) => (
            <button key={style.id} type="button" role="menuitemradio" aria-checked={style.id === state.style} className={style.id === state.style ? "on" : ""} onClick={() => applyStyle(style.id)}>
              {style.label}
              <kbd>{style.keys}</kbd>
            </button>
          ))}
        </Popover>
      )}
      <i />
      <button type="button" className={state.bold ? "on" : ""} aria-label="Bold" aria-pressed={state.bold} disabled={off} onClick={() => editor.chain().focus().toggleBold().run()}>
        <b>B</b>
      </button>
      <button type="button" className={state.italic ? "on" : ""} aria-label="Italic" aria-pressed={state.italic} disabled={off} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <span style={{ fontFamily: "Georgia, serif", fontStyle: "italic" }}>I</span>
      </button>
      <button type="button" className={state.strike ? "on" : ""} aria-label="Strikethrough" aria-pressed={state.strike} disabled={off} onClick={() => editor.chain().focus().toggleStrike().run()}>
        <s>S</s>
      </button>
      <button type="button" className={`mono${state.code ? " on" : ""}`} aria-label="Inline code" aria-pressed={state.code} disabled={off} onClick={() => editor.chain().focus().toggleCode().run()}>
        &lt;/&gt;
      </button>
      <button type="button" className={state.link ? "on" : ""} aria-label="Link" aria-pressed={state.link} disabled={off} onClick={(event) => onLink(event.currentTarget)}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M6.5 9.5 9.5 6.5M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1" />
        </svg>
      </button>
      <button type="button" className={`mono${state.wikilink ? " on" : ""}`} aria-label="Wikilink" disabled={off} onClick={() => toggleWikilink(editor)}>
        [[ ]]
      </button>
      <i />
      <button type="button" className={state.bullets ? "on" : ""} aria-label="Bulleted list" disabled={off} onClick={() => editor.chain().focus().toggleBulletList().run()}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M6 4h8M6 8h8M6 12h8" />
          <circle cx="2.8" cy="4" r=".9" fill="currentColor" />
          <circle cx="2.8" cy="8" r=".9" fill="currentColor" />
          <circle cx="2.8" cy="12" r=".9" fill="currentColor" />
        </svg>
      </button>
      <button type="button" className={state.tasks ? "on" : ""} aria-label="Task list" disabled={off} onClick={() => editor.chain().focus().toggleTaskList().run()}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="2.5" width="4" height="4" rx="1" />
          <path d="m2.8 11 1.2 1.2L6 10M8.5 4.5H14M8.5 11H14" />
        </svg>
      </button>
      <button type="button" aria-label="Table" disabled={off} onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <rect x="2" y="3" width="12" height="10" rx="1.5" />
          <path d="M2 6.5h12M6.5 3v10" />
        </svg>
      </button>
      <i />
      <button type="button" className="mono" style={{ color: "var(--warn)" }} disabled={off} onClick={() => onInsertMarkdown(source(callout))}>
        ::callout
      </button>
      <button type="button" className="mono" style={{ color: "var(--vio)" }} disabled={off} onClick={() => onInsertMarkdown(source(aside))}>
        ::aside
      </button>
      <button type="button" className="mono" disabled={off} onClick={() => onInsertMarkdown(source(code))}>
        ```code
      </button>
      <i />
      <button type="button" aria-label="Upload image" disabled={off} onClick={() => onImage("upload")}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
          <circle cx="6" cy="6.5" r="1.3" />
          <path d="m3 12 3.5-3.5 2.5 2.5 2-2 2.5 2.5" />
        </svg>
      </button>
      <button type="button" disabled={off} onClick={() => onImage("library")}>
        Media
      </button>
      <span className="ed-menu">
        <button type="button" style={{ gap: 6 }} disabled={off} onClick={(event) => onInsertMenu(event.currentTarget)} aria-haspopup="dialog" aria-expanded="false">
          Insert<span className="hd-n">{INSERT_ITEMS.length}</span>
          <Chevron />
        </button>
      </span>
      <i />
      {AI_ACTIONS.map((action, index) => (
        <button key={action} type="button" className="ai" disabled={off || !state.selection || !aiModel} data-tip={aiModel ? (state.selection ? undefined : "Select some text first") : (aiReason ?? undefined)} onClick={() => onAi(action)}>
          {index === 0 && (
            <svg className="k-spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
            </svg>
          )}
          {action}
        </button>
      ))}
      <span className="sp" />
      <button type="button" className="mono" data-tip={grammarOn ? "Grammar check on: click to turn off" : "Grammar check off: click to turn on"} aria-pressed={grammarOn} onClick={toggleGrammar}>
        <span className="dot" style={{ "--c": grammarColour } as CSSProperties} />
        grammar{grammarOn && grammarIssues ? ` · ${grammarIssues}` : ""}
      </button>
    </div>
  );
}

/**
 * The phone's formatting toolbar, pinned above the keyboard (Mobile board, `.mtool`): insert,
 * bold, italic, inline code, wikilink, callout, ✦ continue writing, undo.
 */
export function PhoneToolbar({
  session,
  onInsertMarkdown,
  onInsertMenu,
  onContinue,
}: {
  session: EditorSession;
  onInsertMarkdown: (source: string) => void;
  onInsertMenu: (anchor: HTMLElement) => void;
  onContinue: () => void;
}) {
  const { editor } = session;
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e ? { bold: e.isActive("bold"), italic: e.isActive("italic"), code: e.isActive("code"), wikilink: e.isActive("wikilink"), canUndo: e.can().undo() } : null,
  });
  if (!editor || !state) return null;
  const callout = INSERT_ITEMS.find((item) => item.id === "callout");
  // Buttons keep the editor's focus (and so the keyboard) instead of taking it.
  return (
    <div className="ed-mtool" role="toolbar" aria-label="Formatting" onMouseDown={keepFocus}>
      <button type="button" aria-label="Insert" aria-haspopup="dialog" aria-expanded="false" onClick={(event) => onInsertMenu(event.currentTarget)}>
        ＋
      </button>
      <button type="button" className={state.bold ? "on" : ""} aria-label="Bold" aria-pressed={state.bold} onClick={() => editor.chain().focus().toggleBold().run()}>
        <b>B</b>
      </button>
      <button type="button" className={state.italic ? "on" : ""} aria-label="Italic" aria-pressed={state.italic} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <i>I</i>
      </button>
      <button type="button" className={`mono${state.code ? " on" : ""}`} aria-label="Inline code" aria-pressed={state.code} onClick={() => editor.chain().focus().toggleCode().run()}>
        &lt;/&gt;
      </button>
      <button type="button" className={`mono${state.wikilink ? " on" : ""}`} aria-label="Wikilink" onClick={() => toggleWikilink(editor)}>
        [[ ]]
      </button>
      <button type="button" className="mono callout" onClick={() => onInsertMarkdown(callout?.insert.kind === "markdown" ? callout.insert.source : "")}>
        ::callout
      </button>
      <button type="button" className="ai" aria-label="Continue writing" onClick={onContinue}>
        ✦
      </button>
      <button type="button" aria-label="Undo" disabled={!state.canUndo} onClick={() => editor.chain().focus().undo().run()}>
        ↩
      </button>
    </div>
  );
}

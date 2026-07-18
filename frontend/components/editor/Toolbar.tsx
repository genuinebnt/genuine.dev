"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import { directiveAttrsFromSource } from "./Directive";
import { DIRECTIVE_TEMPLATES } from "./insertTemplates";
import { uploadImage } from "../../lib/auth";
import MediaLibrary from "../admin/MediaLibrary";
import { adminAiSuggest } from "../../lib/admin/client";
import { aiErrorMessage } from "../../lib/editor/aiErrorMessage";
import { editorMarkdown } from "../../lib/editor/editorMarkdown";
import { AiSuggestPanel, type AiPanelState } from "./AiSuggestPanel";

const ASIDE_SRC = ':::aside 🦀 "Ferris\' hot tip"\nA personal note from the mascot.\n:::';
const CALLOUT_SRC = ':::callout ⚠ "Heads up"\nSomething worth flagging.\n:::';

// Formatting controls only. Document actions (Save draft, split/preview) live in the
// status bar, and code-block language/filename live in the contextual side inspector —
// the toolbar deliberately does not duplicate them.
export function Toolbar({ editor, aiConfigured = false }: { editor: Editor; aiConfigured?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const [uploading, setUploading] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  const toggleMenu = () => {
    if (!menuOpen && menuBtnRef.current) {
      const rect = menuBtnRef.current.getBoundingClientRect();
      setMenuPos({ top: rect.bottom, left: rect.left });
    }
    setMenuOpen((o) => !o);
  };

  // Whole-document AI (the "✦ AI" button, and Cmd+K's "Fix grammar"/"Improve
  // this doc" via the same window-event bridge `editor-toggle-zen` uses).
  // Deliberately never touches ProseMirror selection: an earlier version used
  // `editor.chain().focus().selectAll()` to represent "the whole document,"
  // but directive nodes render real `<input>`/`<textarea>` fields in their
  // NodeViews — select-all put those into one giant browser text selection
  // spanning every field in the document, which broke typing anywhere in the
  // editor afterward. Markdown in (`editorMarkdown`), markdown out
  // (`setContent`, which `tiptap-markdown` parses the same way the initial
  // `content` prop is) — no selection involved at any point.
  const aiBtnRef = useRef<HTMLButtonElement>(null);
  const [aiPanelState, setAiPanelState] = useState<AiPanelState>("closed");
  const [aiPanelPos, setAiPanelPos] = useState({ top: 0, left: 0 });
  const [aiInstruction, setAiInstruction] = useState("");
  const [aiSuggestion, setAiSuggestion] = useState("");
  const [aiError, setAiError] = useState("");
  // Bumped on every open/close — `runWholeDocAi` is async, and closing (or
  // reopening) the panel while a request is in flight must not let that
  // stale response land on top of newer panel state.
  const aiRequestIdRef = useRef(0);

  function closeAiPanel() {
    aiRequestIdRef.current += 1;
    setAiPanelState("closed");
  }

  async function runWholeDocAi(instruction: string) {
    const trimmed = instruction.trim();
    if (!trimmed) return;
    const requestId = aiRequestIdRef.current;
    setAiPanelState("loading");
    try {
      const text = editorMarkdown(editor);
      const { suggestion } = await adminAiSuggest({ text, instruction: trimmed, whole_document: true });
      if (aiRequestIdRef.current !== requestId) return;
      setAiSuggestion(suggestion);
      setAiPanelState("result");
    } catch (err) {
      if (aiRequestIdRef.current !== requestId) return;
      setAiError(aiErrorMessage(err));
      setAiPanelState("error");
    }
  }

  function openAiPanel(instruction?: string) {
    aiRequestIdRef.current += 1;
    if (aiBtnRef.current) {
      const rect = aiBtnRef.current.getBoundingClientRect();
      setAiPanelPos({ top: rect.bottom, left: rect.left });
    }
    setAiInstruction("");
    setAiSuggestion("");
    setAiError("");
    setAiPanelState("open");
    if (instruction) void runWholeDocAi(instruction);
  }

  function acceptWholeDocAi() {
    editor.chain().focus().setContent(aiSuggestion).run();
    closeAiPanel();
  }

  // Cmd+K's "AI: Fix grammar & clarity"/"AI: Improve this doc" predefined
  // commands relay their fixed instruction here — the palette is mounted
  // globally with no direct editor reference.
  useEffect(() => {
    function onEditorAiCommand(e: Event) {
      const instruction = (e as CustomEvent<{ instruction?: string }>).detail?.instruction;
      openAiPanel(instruction);
    }
    window.addEventListener("editor-ai-command", onEditorAiCommand);
    return () => window.removeEventListener("editor-ai-command", onEditorAiCommand);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  const insertDirective = (source: string) => {
    // Append a paragraph after the atom directive so the cursor lands after it as a
    // text cursor — otherwise the block stays NodeSelection-selected and the next
    // insert replaces it (can't add blocks back-to-back).
    editor
      .chain()
      .focus()
      .insertContent([
        { type: "directive", attrs: directiveAttrsFromSource(source) },
        { type: "paragraph" },
      ])
      .run();
    setMenuOpen(false);
  };

  const insertFromLibrary = (url: string) => {
    editor.chain().focus().setImage({ src: url }).run();
    setLibraryOpen(false);
  };

  const onPickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage(file);
      editor.chain().focus().setImage({ src: url }).run();
    } catch {
      alert("Image upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const btn = (active: boolean, label: string, onClick: () => void, title?: string, extraClass = "") => (
    <button
      type="button"
      className={`tb-btn${active ? " active" : ""}${extraClass ? ` ${extraClass}` : ""}`}
      title={title ?? label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {label}
    </button>
  );

  return (
    <div className="toolbar-row">
      <div className="tb-group">
        {btn(false, "↩", () => editor.chain().focus().undo().run(), "Undo")}
        {btn(false, "↪", () => editor.chain().focus().redo().run(), "Redo")}
      </div>
      <span className="tb-sep" />
      <div className="tb-group">
        {btn(editor.isActive("bold"), "B", () => editor.chain().focus().toggleBold().run(), "Bold")}
        {btn(editor.isActive("italic"), "I", () => editor.chain().focus().toggleItalic().run(), "Italic", "tb-italic")}
        {btn(editor.isActive("strike"), "S", () => editor.chain().focus().toggleStrike().run(), "Strikethrough", "tb-strike")}
      </div>
      <span className="tb-sep" />
      <div className="tb-group">
        {btn(editor.isActive("heading", { level: 1 }), "H1", () => editor.chain().focus().toggleHeading({ level: 1 }).run())}
        {btn(editor.isActive("heading", { level: 2 }), "H2", () => editor.chain().focus().toggleHeading({ level: 2 }).run())}
        {btn(editor.isActive("heading", { level: 3 }), "H3", () => editor.chain().focus().toggleHeading({ level: 3 }).run())}
      </div>
      <span className="tb-sep" />
      <div className="tb-group">
        {btn(editor.isActive("code"), "`code`", () => editor.chain().focus().toggleCode().run(), "Inline code")}
        {btn(editor.isActive("codeBlock"), "```block", () => editor.chain().focus().toggleCodeBlock().run(), "Code block")}
        {btn(false, "::aside", () => insertDirective(ASIDE_SRC), "Character aside")}
        {btn(false, "::callout", () => insertDirective(CALLOUT_SRC), "Callout")}
      </div>
      <span className="tb-sep" />
      <div className="tb-group">
        {btn(false, "↗ link", () => {
          const prev = editor.getAttributes("link").href as string | undefined;
          const url = window.prompt("Link URL", prev ?? "https://");
          if (url === null) return;
          if (url === "") editor.chain().focus().unsetLink().run();
          else editor.chain().focus().setLink({ href: url }).run();
        }, "Insert link", "action")}
        <label
          className="tb-btn action"
          title="Upload image"
          onMouseDown={(e) => e.preventDefault()}
        >
          {uploading ? "…" : "⊞ img"}
          <input type="file" accept="image/*" hidden onChange={onPickImage} disabled={uploading} />
        </label>
        <button
          type="button"
          className="tb-btn action"
          title="Media library"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setLibraryOpen(true)}
        >
          ⊟ media
        </button>
      </div>
      <span className="tb-sep" />
      <div className="tb-group">
        <button
          type="button"
          className={`tb-btn action${aiPanelState !== "closed" ? " active" : ""}`}
          ref={aiBtnRef}
          title={
            aiConfigured
              ? "AI on the whole document — any instruction, not just a selection"
              : "No AI provider configured — set one in Settings → AI"
          }
          disabled={!aiConfigured}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => (aiPanelState === "closed" ? openAiPanel() : closeAiPanel())}
        >
          ✦ AI
        </button>
        {aiPanelState !== "closed" &&
          createPortal(
            <>
              <div className="tb-menu-scrim" onClick={closeAiPanel} />
              <div
                className="tb-ai-panel-portal"
                style={{ top: aiPanelPos.top, left: aiPanelPos.left }}
              >
                <AiSuggestPanel
                  state={aiPanelState}
                  instruction={aiInstruction}
                  onInstructionChange={setAiInstruction}
                  onRunQuick={(i) => void runWholeDocAi(i)}
                  onRunCustom={() => void runWholeDocAi(aiInstruction)}
                  suggestion={aiSuggestion}
                  error={aiError}
                  onAccept={acceptWholeDocAi}
                  onDiscard={closeAiPanel}
                />
              </div>
            </>,
            document.body,
          )}
      </div>
      <span className="tb-sep" />
      <div className="tb-menu">
        <button
          type="button"
          className="tb-btn"
          ref={menuBtnRef}
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggleMenu}
        >
          + Block ▾
        </button>
        {menuOpen &&
          createPortal(
            <>
              {/* Closes the menu on outside click without needing a document-level listener. */}
              <div className="tb-menu-scrim" onClick={() => setMenuOpen(false)} />
              <div
                className="tb-menu-list tb-menu-list-portal"
                style={{ top: menuPos.top, left: menuPos.left }}
              >
                {DIRECTIVE_TEMPLATES.filter((t) => !["Callout", "Character aside"].includes(t.label)).map((t) => (
                  <button key={t.label} type="button" onClick={() => insertDirective(t.source)}>
                    {t.label}
                  </button>
                ))}
              </div>
            </>,
            document.body,
          )}
      </div>

      {libraryOpen && (
        <MediaLibrary onPick={insertFromLibrary} onClose={() => setLibraryOpen(false)} />
      )}
    </div>
  );
}

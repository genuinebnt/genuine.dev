"use client";

import { useRef, useState } from "react";
import { BubbleMenu } from "@tiptap/react/menus";
import type { Editor } from "@tiptap/react";
import { adminAiSuggest } from "../../lib/admin/client";
import { aiErrorMessage } from "../../lib/editor/aiErrorMessage";
import { AiSuggestPanel, type AiPanelState } from "./AiSuggestPanel";

/** How much surrounding document text to send as AI context — enough for the
 *  model to stay consistent with the piece without ballooning the request. */
const CONTEXT_CHARS = 4000;

/**
 * Floating formatting toolbar shown on text selection. Quick inline actions live
 * here so the sidebar isn't needed for trivial formatting. Hidden for code blocks,
 * images, and directive nodes — those use the contextual inspector instead.
 */
export function EditorBubbleMenu({
  editor,
  aiConfigured = false,
}: {
  editor: Editor;
  /** Whether an AI provider key is configured (`Settings → AI`). When false the
   *  AI button stays disabled rather than opening a panel that can only fail —
   *  the failure path still exists in `runSuggest` as a fallback (e.g. a key
   *  removed in another tab mid-session), but this is the normal case. */
  aiConfigured?: boolean;
}) {
  function setLink() {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL", prev ?? "https://");
    if (url === null) return;
    if (url === "") editor.chain().focus().unsetLink().run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }

  const [aiState, setAiState] = useState<AiPanelState>("closed");
  const [instruction, setInstruction] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [aiError, setAiError] = useState("");
  // Captured when the AI panel opens: the request is async, and the selection
  // could in principle move under it, so Accept must replace *this* range, not
  // whatever happens to be selected when the response comes back.
  const [range, setRange] = useState<{ from: number; to: number } | null>(null);
  // Bumped on every open/close: `runSuggest` is async, so closing the panel
  // (or reopening it on a new selection) while a request is in flight must
  // not let that stale response land — otherwise a late reply for the old
  // selection could overwrite a freshly reopened panel's state, or show a
  // suggestion that doesn't match the currently-selected `range`.
  const requestIdRef = useRef(0);

  function openAiPanel() {
    requestIdRef.current += 1;
    const { from, to } = editor.state.selection;
    setRange({ from, to });
    setInstruction("");
    setSuggestion("");
    setAiError("");
    setAiState("open");
  }

  function closeAiPanel() {
    requestIdRef.current += 1;
    setAiState("closed");
  }

  async function runSuggest(quickInstruction?: string) {
    const finalInstruction = (quickInstruction ?? instruction).trim();
    if (!range || !finalInstruction) return;
    const requestId = requestIdRef.current;
    const text = editor.state.doc.textBetween(range.from, range.to, "\n\n");
    setAiState("loading");
    try {
      const context = editor.getText().slice(0, CONTEXT_CHARS);
      const { suggestion: result } = await adminAiSuggest({ text, instruction: finalInstruction, context });
      if (requestIdRef.current !== requestId) return;
      setSuggestion(result);
      setAiState("result");
    } catch (err) {
      if (requestIdRef.current !== requestId) return;
      setAiError(aiErrorMessage(err));
      setAiState("error");
    }
  }

  function acceptSuggestion() {
    if (!range) return;
    editor.chain().focus().deleteRange(range).insertContent(suggestion).run();
    closeAiPanel();
  }

  const btn = (active: boolean, label: string, onClick: () => void, title: string) => (
    <button
      type="button"
      className={`bm-btn${active ? " active" : ""}`}
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {label}
    </button>
  );

  return (
    <BubbleMenu
      editor={editor}
      options={{ placement: "top" }}
      shouldShow={({ editor: ed, from, to }) =>
        from !== to &&
        !ed.isActive("codeBlock") &&
        !ed.isActive("image") &&
        !ed.isActive("directive")
      }
    >
      <div className="bubble-menu-wrap">
        <div className="bubble-menu">
          {btn(editor.isActive("bold"), "B", () => editor.chain().focus().toggleBold().run(), "Bold")}
          {btn(editor.isActive("italic"), "i", () => editor.chain().focus().toggleItalic().run(), "Italic")}
          {btn(editor.isActive("strike"), "S", () => editor.chain().focus().toggleStrike().run(), "Strikethrough")}
          {btn(editor.isActive("code"), "</>", () => editor.chain().focus().toggleCode().run(), "Inline code")}
          {btn(editor.isActive("link"), "🔗", setLink, "Link")}
          <span className="bm-sep" />
          {btn(editor.isActive("heading", { level: 2 }), "H2", () => editor.chain().focus().toggleHeading({ level: 2 }).run(), "Heading 2")}
          {btn(editor.isActive("heading", { level: 3 }), "H3", () => editor.chain().focus().toggleHeading({ level: 3 }).run(), "Heading 3")}
          {btn(editor.isActive("blockquote"), "❝", () => editor.chain().focus().toggleBlockquote().run(), "Quote")}
          {btn(editor.isActive("bulletList"), "•", () => editor.chain().focus().toggleBulletList().run(), "Bullet list")}
          <span className="bm-sep" />
          <button
            type="button"
            className={`bm-btn${aiState !== "closed" ? " active" : ""}`}
            title={aiConfigured ? "AI actions" : "No AI provider configured — set one in Settings → AI"}
            disabled={!aiConfigured}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => (aiState === "closed" ? openAiPanel() : closeAiPanel())}
          >
            ✦ AI
          </button>
        </div>

        <AiSuggestPanel
          state={aiState}
          instruction={instruction}
          onInstructionChange={setInstruction}
          onRunQuick={(i) => runSuggest(i)}
          onRunCustom={() => runSuggest()}
          suggestion={suggestion}
          error={aiError}
          onAccept={acceptSuggestion}
          onDiscard={closeAiPanel}
        />
      </div>
    </BubbleMenu>
  );
}

"use client";

import { useEffect, useState } from "react";
import { BubbleMenu } from "@tiptap/react/menus";
import type { Editor } from "@tiptap/react";
import { adminAiSuggest } from "../../lib/admin/client";
import { aiErrorMessage } from "../../lib/editor/aiErrorMessage";

const QUICK_ACTIONS: { label: string; instruction: string }[] = [
  { label: "Rewrite", instruction: "Rewrite this text for clarity, keeping the same meaning and roughly the same length." },
  { label: "Expand", instruction: "Expand this text with more detail and explanation." },
  { label: "Shorten", instruction: "Shorten this text while keeping the key meaning." },
  { label: "Fix tone", instruction: "Fix the tone of this text to be clear and professional, matching a technical blog." },
];

/** How much surrounding document text to send as AI context — enough for the
 *  model to stay consistent with the piece without ballooning the request. */
const CONTEXT_CHARS = 4000;

type AiPanelState = "closed" | "open" | "loading" | "result" | "error";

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

  function openAiPanel() {
    const { from, to } = editor.state.selection;
    setRange({ from, to });
    setInstruction("");
    setSuggestion("");
    setAiError("");
    setAiState("open");
  }

  function closeAiPanel() {
    setAiState("closed");
  }

  async function runSuggest(quickInstruction?: string, explicitRange?: { from: number; to: number }) {
    const finalInstruction = (quickInstruction ?? instruction).trim();
    // `range` state set by a just-called `setRange` isn't visible yet inside
    // this same call (React state, not a ref) — the whole-doc bridge below
    // passes the range explicitly rather than relying on that timing.
    const effectiveRange = explicitRange ?? range;
    if (!effectiveRange || !finalInstruction) return;
    const text = editor.state.doc.textBetween(effectiveRange.from, effectiveRange.to, "\n\n");
    setRange(effectiveRange);
    setAiState("loading");
    try {
      const context = editor.getText().slice(0, CONTEXT_CHARS);
      const { suggestion: result } = await adminAiSuggest({ text, instruction: finalInstruction, context });
      setSuggestion(result);
      setAiState("result");
    } catch (err) {
      setAiError(aiErrorMessage(err));
      setAiState("error");
    }
  }

  // Cmd+K's "AI: Fix grammar & clarity" / "AI: Improve this doc" predefined
  // commands, and the toolbar's always-visible AI button, relay here via the
  // same window-event bridge `editor-toggle-zen` already uses — both are
  // mounted globally/statically with no direct editor reference. Reuses this
  // exact Accept/Discard flow on a select-all range rather than a separate
  // whole-doc review UI. `detail.instruction` present → run it immediately
  // (the two fixed Cmd+K commands); absent → just select-all and open the
  // panel, same as clicking the "✦ AI" button on a real selection, so the
  // toolbar button supports *any* instruction, not only those two presets.
  useEffect(() => {
    function onEditorAiCommand(e: Event) {
      const instruction = (e as CustomEvent<{ instruction?: string }>).detail?.instruction;
      editor.chain().focus().selectAll().run();
      const { from, to } = editor.state.selection;
      setRange({ from, to });
      setInstruction("");
      setSuggestion("");
      setAiError("");
      setAiState("open");
      if (instruction) void runSuggest(instruction, { from, to });
    }
    window.addEventListener("editor-ai-command", onEditorAiCommand);
    return () => window.removeEventListener("editor-ai-command", onEditorAiCommand);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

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

        {aiState !== "closed" && (
          <div className="bm-ai-panel">
            {(aiState === "open" || aiState === "error") && (
              <>
                <div className="bm-ai-quick">
                  {QUICK_ACTIONS.map((a) => (
                    <button
                      key={a.label}
                      type="button"
                      className="bm-ai-quick-btn"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => runSuggest(a.instruction)}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
                <div className="bm-ai-instruction-row">
                  <input
                    className="bm-ai-input"
                    placeholder="Or describe what you want…"
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") runSuggest();
                    }}
                  />
                  <button
                    type="button"
                    className="bm-ai-go"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => runSuggest()}
                    disabled={!instruction.trim()}
                  >
                    Go
                  </button>
                </div>
                {aiState === "error" && <div className="bm-ai-error">{aiError}</div>}
              </>
            )}
            {aiState === "loading" && <div className="bm-ai-loading">Thinking…</div>}
            {aiState === "result" && (
              <>
                <div className="bm-ai-suggestion">{suggestion}</div>
                <div className="bm-ai-actions">
                  <button
                    type="button"
                    className="bm-ai-accept"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={acceptSuggestion}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="bm-ai-discard"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={closeAiPanel}
                  >
                    Discard
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </BubbleMenu>
  );
}

"use client";

import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { useEffect, useState } from "react";
import StarterKit from "@tiptap/starter-kit";
import { Image } from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { common, createLowlight } from "lowlight";
import { Markdown } from "tiptap-markdown";

import { Directive } from "./Directive";
import { CodeBlockMeta } from "./CodeBlockMeta";
import { SlashCommand } from "./slashCommands";
import { GrammarCheck, type DirectiveGrammarIssue } from "./GrammarCheck";
import { Toolbar } from "./Toolbar";
import { EditorBubbleMenu } from "./EditorBubbleMenu";
import { adminGetAiSettings } from "../../lib/admin/client";

const lowlight = createLowlight(common);

/** tiptap-markdown storage is added by the Markdown extension at runtime. */
export function editorMarkdown(editor: Editor): string {
  return (editor.storage as unknown as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown();
}

/**
 * WYSIWYG markdown editor. Standard rich text via TipTap/StarterKit, plus an
 * Image node (upload), tables, an attributed code block, and `:::` directive
 * blocks. Content is parsed from / serialized to Markdown so the backend render
 * pipeline stays the source of truth.
 */
export function RichEditor({
  value,
  onChange,
  onEditorReady,
  onGrammarDirectiveIssues,
}: {
  value: string;
  onChange: (markdown: string) => void;
  onEditorReady?: (editor: Editor) => void;
  onGrammarDirectiveIssues?: (issues: DirectiveGrammarIssue[]) => void;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        codeBlock: false,
        link: { openOnClick: false },
      }),
      CodeBlockMeta.configure({ lowlight, defaultLanguage: "plaintext" }),
      Image,
      TableKit,
      Directive,
      SlashCommand,
      GrammarCheck.configure({
        onDirectiveIssues: (issues) => onGrammarDirectiveIssues?.(issues),
      }),
      Markdown.configure({ html: false, transformPastedText: true }),
    ],
    content: value,
    onUpdate: ({ editor }) => onChange(editorMarkdown(editor)),
  });

  useEffect(() => {
    if (editor) onEditorReady?.(editor);
  }, [editor, onEditorReady]);

  // Checked once per editor mount, not on every selection — the AI button
  // should read as disabled/enabled instantly rather than flashing enabled
  // and then failing on the first click of a session with no key set.
  const [aiConfigured, setAiConfigured] = useState(false);
  useEffect(() => {
    adminGetAiSettings()
      .then((settings) => setAiConfigured(Boolean(settings.api_key_masked)))
      .catch(() => setAiConfigured(false));
  }, []);

  if (!editor) return <div className="tt-loading">Loading editor…</div>;

  return (
    <div className="tt-editor">
      <Toolbar editor={editor} aiConfigured={aiConfigured} />
      <EditorBubbleMenu editor={editor} aiConfigured={aiConfigured} />
      <EditorContent editor={editor} className="tt-content" />
    </div>
  );
}

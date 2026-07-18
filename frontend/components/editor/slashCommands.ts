import { Extension, type Editor, type Range } from "@tiptap/core";
import Suggestion from "@tiptap/suggestion";
import { ReactRenderer } from "@tiptap/react";

import { SlashMenu, type SlashMenuHandle } from "./SlashMenu";
import { directiveAttrsFromSource } from "./Directive";
import { DIRECTIVE_TEMPLATES } from "./insertTemplates";
import { adminAiSuggest } from "../../lib/admin/client";
import { aiErrorMessage } from "../../lib/editor/aiErrorMessage";
import { AiSuggestPanel, type AiPanelState } from "./AiSuggestPanel";

export type SlashItem = {
  title: string;
  subtitle?: string;
  run: (editor: Editor, range: Range) => void;
};

const insertDirective = (source: string) => (editor: Editor, range: Range) =>
  editor
    .chain()
    .focus()
    .deleteRange(range)
    // Directive is an atom: inserting it alone leaves it NodeSelection-selected, so the
    // next insert would replace it. Append a paragraph so the cursor lands after the
    // block as a text cursor and further blocks can be added back-to-back.
    .insertContent([
      { type: "directive", attrs: directiveAttrsFromSource(source) },
      { type: "paragraph" },
    ])
    .run();

/** How much surrounding document text to send as AI context — matches the
 *  BubbleMenu AI panel's own budget for the same tradeoff (model consistency
 *  vs. request size). */
const AI_CONTEXT_CHARS = 4000;

/** Generates new content at the cursor from a free-text instruction — no
 *  selection to transform, unlike the BubbleMenu's AI actions, so this asks
 *  `/admin/ai/suggest` to *write* rather than *edit* (empty `text`).
 *
 *  Opens the same `AiSuggestPanel` the BubbleMenu/Toolbar AI actions already
 *  use (quick actions, instruction input, loading/result/error, Accept/
 *  Discard) instead of a native `window.prompt` — this file has no React
 *  render tree of its own (it's a vanilla ProseMirror plugin, like
 *  `SlashCommand` below), so the panel is mounted imperatively via
 *  `ReactRenderer`, the same mechanism `SlashMenu` itself already uses a few
 *  lines down — not a new pattern, just applied to a second component. */
const insertAiGenerated = (editor: Editor, range: Range) => {
  const context = editor.getText().slice(0, AI_CONTEXT_CHARS);

  let instruction = "";
  let state: AiPanelState = "open";
  let suggestion = "";
  let error = "";
  let component: ReactRenderer | null = null;
  let popover: HTMLDivElement | null = null;

  const close = () => {
    document.removeEventListener("mousedown", onOutsideClick);
    document.removeEventListener("keydown", onKeyDown);
    popover?.remove();
    popover = null;
    component?.destroy();
    component = null;
  };

  const render = () => {
    component?.updateProps({
      state,
      instruction,
      onInstructionChange: (value: string) => {
        instruction = value;
        render();
      },
      onRunQuick: (i: string) => run(i),
      onRunCustom: () => run(instruction),
      suggestion,
      error,
      onAccept: () => {
        editor.chain().focus().insertContentAt(range.from, suggestion).run();
        close();
      },
      onDiscard: close,
    });
  };

  const run = (rawInstruction: string) => {
    const trimmed = rawInstruction.trim();
    if (!trimmed) return;
    state = "loading";
    render();
    adminAiSuggest({ text: "", instruction: trimmed, context })
      .then(({ suggestion: result }) => {
        suggestion = result;
        state = "result";
        render();
      })
      .catch((err) => {
        error = aiErrorMessage(err);
        state = "error";
        render();
      });
  };

  const onOutsideClick = (e: MouseEvent) => {
    if (popover && !popover.contains(e.target as Node)) close();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") close();
  };

  // Clears the "/ai" trigger text immediately — the panel covers the same
  // "what do you want here" question a leftover slash command would.
  editor.chain().focus().deleteRange(range).run();

  component = new ReactRenderer(AiSuggestPanel, {
    props: {
      state,
      instruction,
      onInstructionChange: (value: string) => {
        instruction = value;
        render();
      },
      onRunQuick: (i: string) => run(i),
      onRunCustom: () => run(instruction),
      suggestion,
      error,
      onAccept: () => {
        editor.chain().focus().insertContentAt(range.from, suggestion).run();
        close();
      },
      onDiscard: close,
    },
    editor,
  });
  popover = document.createElement("div");
  popover.className = "slash-ai-popover";
  popover.appendChild(component.element);
  document.body.appendChild(popover);

  const coords = editor.view.coordsAtPos(range.from);
  popover.style.position = "fixed";
  popover.style.top = `${coords.bottom + 6}px`;
  popover.style.left = `${coords.left}px`;

  document.addEventListener("mousedown", onOutsideClick);
  document.addEventListener("keydown", onKeyDown);
};

const COMMANDS: SlashItem[] = [
  { title: "AI: Write here…", subtitle: "generate new content from a prompt", run: insertAiGenerated },
  { title: "Heading 2", subtitle: "section heading", run: (e, r) => e.chain().focus().deleteRange(r).toggleHeading({ level: 2 }).run() },
  { title: "Heading 3", subtitle: "sub-heading", run: (e, r) => e.chain().focus().deleteRange(r).toggleHeading({ level: 3 }).run() },
  { title: "Bullet list", run: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run() },
  { title: "Numbered list", run: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run() },
  { title: "Quote", run: (e, r) => e.chain().focus().deleteRange(r).toggleBlockquote().run() },
  { title: "Code block", subtitle: "fenced code with language", run: (e, r) => e.chain().focus().deleteRange(r).toggleCodeBlock().run() },
  { title: "Divider", run: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run() },
  { title: "Table", subtitle: "3×3 with header", run: (e, r) => e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  ...DIRECTIVE_TEMPLATES.map((t) => ({ title: t.label, subtitle: "directive block", run: insertDirective(t.source) })),
];

/** `/` command menu — insert blocks/directives without leaving the keyboard. */
export const SlashCommand = Extension.create({
  name: "slashCommand",

  addProseMirrorPlugins() {
    return [
      Suggestion<SlashItem>({
        editor: this.editor,
        char: "/",
        // Only trigger at the start of an empty-ish line so `/` mid-sentence is literal.
        allowSpaces: false,
        startOfLine: true,
        command: ({ editor, range, props }) => props.run(editor, range),
        items: ({ query }) =>
          COMMANDS.filter((c) => c.title.toLowerCase().includes(query.toLowerCase())).slice(0, 12),
        render: () => {
          let component: ReactRenderer<SlashMenuHandle> | null = null;
          let popover: HTMLDivElement | null = null;

          const place = (rect: DOMRect | null | undefined) => {
            if (!popover || !rect) return;
            popover.style.top = `${rect.bottom + 6}px`;
            popover.style.left = `${rect.left}px`;
          };

          return {
            onStart: (props) => {
              component = new ReactRenderer(SlashMenu, {
                props: { items: props.items, command: (item: SlashItem) => props.command(item) },
                editor: props.editor,
              });
              popover = document.createElement("div");
              popover.className = "slash-popover";
              popover.appendChild(component.element);
              document.body.appendChild(popover);
              place(props.clientRect?.());
            },
            onUpdate: (props) => {
              component?.updateProps({ items: props.items, command: (item: SlashItem) => props.command(item) });
              place(props.clientRect?.());
            },
            onKeyDown: (props) => {
              if (props.event.key === "Escape") {
                popover?.remove();
                popover = null;
                return true;
              }
              return component?.ref?.onKeyDown(props) ?? false;
            },
            onExit: () => {
              popover?.remove();
              popover = null;
              component?.destroy();
              component = null;
            },
          };
        },
      }),
    ];
  },
});

import { Extension, type JSONContent } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { singleUrl } from "../../../lib/editor/clipboard";
import { loadedRenderer } from "../../../lib/editor/renderWasm";

export type MarkdownPasteOptions = {
  /** Told how much a paste turned into, for the "Pasted markdown → 12 blocks" toast. */
  onPasted: (summary: { blocks: number; directives: number; undo: () => void }) => void;
};

/** Text that reads as Markdown rather than a sentence: a heading, a list, a fence, a directive,
 *  a link or emphasis. Plain prose pastes as plain text, as it would anywhere. */
const LOOKS_LIKE_MARKDOWN = /^(#{1,6} |[-*+] |\d+\. |> |```|~~~|:::|\| )|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\[\[[^\]]+\]\]/m;

/**
 * Pasting Markdown makes blocks: the text is read by the same WASM codec that loads a
 * document, so a pasted directive becomes the directive, not its source as text. Rich
 * clipboard content (copied from a page or from the editor itself) pastes as usual.
 */
export const MarkdownPaste = Extension.create<MarkdownPasteOptions>({
  name: "markdownPaste",

  addOptions() {
    return { onPasted: () => {} };
  },

  addProseMirrorPlugins() {
    const { editor, options } = this;
    return [
      new Plugin({
        key: new PluginKey("markdownPaste"),
        props: {
          handlePaste(view, event) {
            const data = event.clipboardData;
            if (!data) return false;
            // A URL pasted over selected text links that text, whatever else the clipboard holds.
            const url = singleUrl(data.getData("text/plain"));
            if (url && !view.state.selection.empty && !view.state.selection.$from.parent.type.spec.code) {
              editor.chain().focus().setLink({ href: url }).run();
              return true;
            }
            if (data.types.includes("text/html")) return false;
            const markdown = data.getData("text/plain");
            if (!LOOKS_LIKE_MARKDOWN.test(markdown)) return false;
            // Inside code, text is code.
            if (view.state.selection.$from.parent.type.spec.code) return false;
            const content = (loadedRenderer().parse(markdown).content ?? []) as JSONContent[];
            if (content.length === 0) return false;
            editor.chain().focus().insertContent(content).run();
            options.onPasted({
              blocks: content.length,
              directives: content.filter((block) => ["directive", "callout", "aside"].includes(block.type ?? "")).length,
              undo: () => editor.commands.undo(),
            });
            return true;
          },
        },
      }),
    ];
  },
});

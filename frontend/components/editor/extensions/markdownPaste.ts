import { Extension, type JSONContent } from "@tiptap/core";
import { DOMParser, type Schema } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { singleUrl } from "../../../lib/editor/clipboard";
import { readPastedHtml } from "../../../lib/editor/pastedHtml";
import { loadedRenderer } from "../../../lib/editor/renderWasm";

export type MarkdownPasteOptions = {
  /** Told how much a paste turned into, for the "Pasted markdown → 12 blocks" toast. */
  onPasted: (summary: { blocks: number; directives: number; undo: () => void }) => void;
};

/** The page of this site that an address opens, so that a pasted one becomes a page link. The workspace sets it once it has the pages. */
export type MarkdownPasteStorage = { pageAt: (url: string) => { slug: string; title: string } | null };

declare module "@tiptap/core" {
  interface Storage {
    markdownPaste: MarkdownPasteStorage;
  }
}

/** Text that reads as Markdown rather than a sentence: a heading, a list, a fence, a directive,
 *  a link or emphasis. Plain prose pastes as plain text, as it would anywhere. */
const LOOKS_LIKE_MARKDOWN = /^(#{1,6} |[-*+] |\d+\. |> |```|~~~|:::|\| )|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\[\[[^\]]+\]\]/m;

/** What a piece of a pasted page says, as Markdown. */
function toMarkdown(schema: Schema, html: string): string {
  const body = new window.DOMParser().parseFromString(html, "text/html").body;
  return loadedRenderer().serialize(DOMParser.fromSchema(schema).parse(body));
}

/**
 * Pasting Markdown makes blocks: the text is read by the same WASM codec that loads a
 * document, so a pasted directive becomes the directive, not its source as text. Rich
 * clipboard content (copied from a page or from the editor itself) pastes as usual, once the blocks other apps write in
 * their own way are put in ours (`pastedHtml.ts`).
 */
export const MarkdownPaste = Extension.create<MarkdownPasteOptions, MarkdownPasteStorage>({
  name: "markdownPaste",

  addOptions() {
    return { onPasted: () => {} };
  },

  addStorage() {
    return { pageAt: () => null };
  },

  addProseMirrorPlugins() {
    const { editor, options, storage } = this;
    return [
      new Plugin({
        key: new PluginKey("markdownPaste"),
        props: {
          transformPastedHTML: (html) => readPastedHtml(html, (inner) => toMarkdown(editor.schema, inner)),
          handlePaste(view, event) {
            const data = event.clipboardData;
            if (!data) return false;
            // A URL pasted over selected text links that text, whatever else the clipboard holds.
            const url = singleUrl(data.getData("text/plain"));
            const inCode = view.state.selection.$from.parent.type.spec.code;
            const page = url && !inCode ? storage.pageAt(url) : null;
            if (page) {
              const link = { type: "wikilink", attrs: { target: page.slug } };
              const chain = editor.chain().focus();
              if (view.state.selection.empty) chain.insertContent({ type: "text", text: page.title, marks: [link] }).run();
              else chain.unsetMark("link").setMark(link.type, link.attrs).run();
              return true;
            }
            if (url && !view.state.selection.empty && !inCode) {
              editor.chain().focus().setLink({ href: url }).run();
              return true;
            }
            if (url && !inCode) return editor.commands.pasteLink(url);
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

import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/** The line shown under a tested code block. */
export type CodeResultLine = { tone: string; text: string };

/** A result belongs to the code it ran, so an edited block loses its line and a moved one keeps it. */
export const codeResultKey = (language: string, code: string) => `${language}\u0000${code}`;

declare module "@tiptap/core" {
  interface Storage {
    codeResults: { byCode: Map<string, CodeResultLine> };
  }
}

const key = new PluginKey<DecorationSet>("codeResults");

function lineElement({ tone, text }: CodeResultLine): HTMLElement {
  const line = document.createElement("div");
  line.className = "ed-code-result";
  line.contentEditable = "false";
  line.style.setProperty("--c", tone);
  const dot = document.createElement("i");
  const words = document.createElement("span");
  words.textContent = text;
  line.append(dot, words);
  return line;
}

/**
 * The result of "Test all blocks" under each block it ran (board "Code blocks … under the block"). The text comes from
 * `storage.byCode`, which the Checks hook fills; `refreshCodeResults` redraws after it changes.
 */
export const CodeResults = Extension.create({
  name: "codeResults",
  addStorage() {
    return { byCode: new Map<string, CodeResultLine>() };
  },
  addProseMirrorPlugins() {
    const { storage } = this;
    return [
      new Plugin({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply(transaction, previous, _before, state) {
            if (!transaction.docChanged && !transaction.getMeta(key)) return previous;
            const widgets: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (node.type.name !== "codeBlock") return true;
              const line = storage.byCode.get(codeResultKey(String(node.attrs.language ?? ""), node.textContent));
              if (line && node.attrs.runnable === true) widgets.push(Decoration.widget(pos + node.nodeSize, () => lineElement(line), { side: -1, key: `${line.tone}${line.text}` }));
              return false;
            });
            return DecorationSet.create(state.doc, widgets);
          },
        },
        props: {
          decorations: (state) => key.getState(state),
        },
      }),
    ];
  },
});

/** Redraws the lines after `storage.codeResults.byCode` changed. */
export function refreshCodeResults(editor: Editor): void {
  editor.view.dispatch(editor.state.tr.setMeta(key, true));
}

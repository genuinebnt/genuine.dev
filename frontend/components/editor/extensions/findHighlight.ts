import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

const key = new PluginKey<DecorationSet>("findHighlight");

type Hit = { from: number; to: number };

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    findHighlight: {
      /** Marks every match of the open search in the text, the current one stronger; an empty list takes the marks away. */
      showFound: (hits: Hit[], current: number) => ReturnType;
    };
  }
}

/** The marks Find leaves in the text while it is open. They are drawn over the page and never reach the document or its history. */
export const FindHighlight = Extension.create({
  name: "findHighlight",

  addCommands() {
    return {
      showFound:
        (hits, current) =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            const marks = hits.map(({ from, to }, index) => Decoration.inline(from, to, { class: index === current ? "ed-match on" : "ed-match" }));
            tr.setMeta(key, DecorationSet.create(tr.doc, marks));
          }
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, marks) => (tr.getMeta(key) as DecorationSet | undefined) ?? marks.map(tr.mapping, tr.doc),
        },
        props: { decorations: (state) => key.getState(state) },
      }),
    ];
  },
});

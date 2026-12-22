import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

type Range = { from: number; to: number };
type Mark = Range & { class: string };

/** Who drew the marks; each layer is replaced as a whole and leaves the other alone. */
type Layer = "find" | "spoken";
type Layers = Record<Layer, DecorationSet>;

const key = new PluginKey<Layers>("textMarks");

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    textMarks: {
      /** Marks every match of the open search in the text, the current one stronger; an empty list takes the marks away. */
      showFound: (hits: Range[], current: number) => ReturnType;
      /** Marks the sentence being read aloud; `null` takes the mark away. */
      showSpoken: (sentence: Range | null) => ReturnType;
    };
  }
}

/** Marks drawn over the page while something points at the text. They never reach the document or its history. */
export const TextMarks = Extension.create({
  name: "textMarks",

  addCommands() {
    const show = (layer: Layer, marks: Mark[]) => {
      return ({ tr, dispatch }: { tr: Transaction; dispatch?: unknown }) => {
        if (dispatch) tr.setMeta(key, { [layer]: DecorationSet.create(tr.doc, marks.map(({ from, to, class: name }) => Decoration.inline(from, to, { class: name }))) });
        return true;
      };
    };
    return {
      showFound: (hits, current) => show("find", hits.map(({ from, to }, index) => ({ from, to, class: index === current ? "ed-match on" : "ed-match" }))),
      showSpoken: (sentence) => show("spoken", sentence ? [{ from: sentence.from, to: sentence.to, class: "ed-spoken" }] : []),
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<Layers>({
        key,
        state: {
          init: () => ({ find: DecorationSet.empty, spoken: DecorationSet.empty }),
          apply: (tr, { find, spoken }) => ({ find: find.map(tr.mapping, tr.doc), spoken: spoken.map(tr.mapping, tr.doc), ...(tr.getMeta(key) as Partial<Layers> | undefined) }),
        },
        props: {
          decorations: (state) => {
            const layers = key.getState(state);
            return layers && layers.find.add(state.doc, layers.spoken.find());
          },
        },
      }),
    ];
  },
});

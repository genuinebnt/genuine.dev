import { Extension } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    sourceView: {
      /** Opens the source box of the block at `pos`, selecting the block. */
      openSource: (pos: number) => ReturnType;
      closeSource: () => ReturnType;
    };
  }
}

const key = new PluginKey<number | null>("sourceView");

/** Where the block whose source is open starts, or `null`. */
export const openSourceAt = (state: EditorState): number | null => key.getState(state) ?? null;

/**
 * Which block shows its source: kept in the editor's state, as the block's bar opens and closes it from outside the
 * block's own view. Selecting anything else closes it.
 */
export const SourceView = Extension.create({
  name: "sourceView",

  addCommands() {
    return {
      openSource:
        (pos) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setSelection(NodeSelection.create(tr.doc, pos)).setMeta(key, pos);
          return true;
        },
      closeSource:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(key, -1);
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<number | null>({
        key,
        state: {
          init: () => null,
          apply(tr, open, _old, next) {
            const asked = tr.getMeta(key) as number | undefined;
            const pos = asked ?? (open === null ? null : tr.mapping.map(open));
            if (pos === null || pos < 0) return null;
            return next.selection instanceof NodeSelection && next.selection.from === pos ? pos : null;
          },
        },
      }),
    ];
  },
});

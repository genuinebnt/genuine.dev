import { Extension } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { barTarget } from "../../../lib/editor/blockBar";
import { hasCodeWindow } from "../../../lib/editor/blockCode";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    sourceView: {
      /** Opens the source box under the block at `pos`, selecting the block. */
      openSource: (pos: number) => ReturnType;
      /** Opens the block at `pos` in the code window. */
      openCodeWindow: (pos: number) => ReturnType;
      /** Closes whichever of the two is open and leaves its block selected. */
      closeSource: () => ReturnType;
    };
  }
}

/** The block whose source is open, and whether that is the box under it or the large window. */
type OpenSource = { pos: number; as: "box" | "window" };

const key = new PluginKey<OpenSource | null>("sourceView");

/** Where the block whose source box is open starts, or `null`. */
export const openSourceAt = (state: EditorState): number | null => {
  const open = key.getState(state);
  return open?.as === "box" ? open.pos : null;
};

/** Where the block shown in the code window starts, or `null`. */
export const codeWindowAt = (state: EditorState): number | null => {
  const open = key.getState(state);
  return open?.as === "window" ? open.pos : null;
};

/**
 * Which block shows its source: kept in the editor's state, as the block's bar opens and closes it from outside the
 * block's own view. Selecting anything else closes the box; the window covers the page, so only closing it, or losing its
 * block, does.
 */
export const SourceView = Extension.create({
  name: "sourceView",

  addCommands() {
    const open =
      (as: OpenSource["as"]) =>
      (pos: number) =>
      ({ tr, dispatch }: { tr: EditorState["tr"]; dispatch?: unknown }) => {
        // What is typed there is undone there: it starts an undo step of its own.
        if (dispatch) closeHistory(tr.setSelection(NodeSelection.create(tr.doc, pos)).setMeta(key, { pos, as }));
        return true;
      };
    return {
      openSource: open("box"),
      openCodeWindow: open("window"),
      closeSource:
        () =>
        ({ tr, state, dispatch }) => {
          const was = key.getState(state);
          if (dispatch) {
            tr.setMeta(key, "closed");
            if (was && tr.doc.nodeAt(was.pos)) tr.setSelection(NodeSelection.create(tr.doc, was.pos));
          }
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      // A code project takes the same keys for its own popup.
      "Mod-Shift-e": ({ editor }) => {
        const target = barTarget(editor.state);
        return target !== null && hasCodeWindow(target.node) && editor.commands.openCodeWindow(target.pos);
      },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<OpenSource | null>({
        key,
        state: {
          init: () => null,
          apply(tr, was, _old, next) {
            const asked = tr.getMeta(key) as OpenSource | "closed" | undefined;
            if (asked === "closed") return null;
            if (asked) return asked;
            if (!was) return null;
            const pos = tr.mapping.map(was.pos);
            if (was.as === "window") return next.doc.nodeAt(pos)?.type === tr.before.nodeAt(was.pos)?.type ? moved(was, pos) : null;
            return next.selection instanceof NodeSelection && next.selection.from === pos ? moved(was, pos) : null;
          },
        },
      }),
    ];
  },
});

const moved = (was: OpenSource, pos: number): OpenSource => (was.pos === pos ? was : { ...was, pos });

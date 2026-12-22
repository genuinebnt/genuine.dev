import { Extension } from "@tiptap/core";
import { isAskedByLine } from "../../../lib/editor/askKinds";
import { NodeSelection, Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";

/** The drawing being asked about, and the box or arrow of it that was tapped (`data-part`). */
export type DrawingAskState = { pos: number; part: string | null };

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    drawingAsk: {
      /** Opens the ask box under the drawing at `pos`, about one of its parts or all of it, selecting the block. */
      askDrawing: (pos: number, part?: string | null) => ReturnType;
      closeDrawingAsk: () => ReturnType;
    };
  }
}

/** Boxes and arrows, as a recipe or as a picture. With the kinds that are asked about line by line, the blocks asked about under themselves. */
const DRAWINGS = new Set(["flow", "diagram"]);
export const isDrawing = (node: { type: { name: string }; attrs: Record<string, unknown> }): boolean => {
  const name = String(node.attrs.name);
  return node.type.name === "directive" && (DRAWINGS.has(name) || isAskedByLine(name));
};

const key = new PluginKey<DrawingAskState | null>("drawingAsk");

export const drawingAskAt = (state: EditorState): DrawingAskState | null => key.getState(state) ?? null;

/** Which drawing has its ask box open: in the editor's state, as both the block's bar and a tap on a box open it. */
export const DrawingAsk = Extension.create({
  name: "drawingAsk",

  addCommands() {
    return {
      askDrawing:
        (pos, part = null) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setSelection(NodeSelection.create(tr.doc, pos)).setMeta(key, { pos, part });
          return true;
        },
      closeDrawingAsk:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(key, "closed");
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<DrawingAskState | null>({
        key,
        state: {
          init: () => null,
          apply(tr, open, _old, next) {
            const asked = tr.getMeta(key) as DrawingAskState | "closed" | undefined;
            if (asked === "closed") return null;
            const now = asked ?? (open && (tr.docChanged ? { ...open, pos: tr.mapping.map(open.pos) } : open));
            return now && next.selection instanceof NodeSelection && next.selection.from === now.pos ? now : null;
          },
        },
      }),
    ];
  },
});

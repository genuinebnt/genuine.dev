import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { blocksIn, targetBlocks } from "../../../lib/editor/blockRange";

const key = new PluginKey("typewriter");

/**
 * Typewriter mode: the line being written stays in the middle of the page and the other
 * blocks fade back. Off until the workspace sets `storage.enabled`.
 */
export const Typewriter = Extension.create({
  name: "typewriter",

  addStorage() {
    return { enabled: false };
  },

  addProseMirrorPlugins() {
    const { storage } = this;
    return [
      new Plugin({
        key,
        props: {
          decorations(state) {
            if (!storage.enabled) return null;
            const run = targetBlocks(state);
            if (!run) return null;
            return DecorationSet.create(state.doc, blocksIn(state.doc, run).map(({ from, to }) => Decoration.node(from, to, { class: "ed-here" })));
          },
        },
        view: () => ({
          update(view, previous) {
            if (!storage.enabled || view.state.selection.eq(previous.selection) || !view.hasFocus()) return;
            const scroller = view.dom.closest<HTMLElement>(".ed-scroll");
            if (!scroller) return;
            const caret = view.coordsAtPos(view.state.selection.head);
            const frame = scroller.getBoundingClientRect();
            const offset = caret.top - (frame.top + frame.height / 2);
            if (Math.abs(offset) < 4) return;
            const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            scroller.scrollBy({ top: offset, behavior: calm ? "auto" : "smooth" });
          },
        }),
      }),
    ];
  },
});

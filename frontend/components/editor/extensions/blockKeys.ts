import { Extension, type Editor } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey, Selection, TextSelection, type EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { blockRunOf, selectBlocks, stepBlocks, targetBlocks, wholeBlocks, type BlockRun } from "../../../lib/editor/blockRange";

/** Moves a block selection with an arrow key. A block picked as a node with the plain arrows leaves for the text, as a caret passing over it must. */
function step(editor: Editor, direction: -1 | 1, extend: boolean): boolean {
  const { state, view } = editor;
  if (!extend && !blockRunOf(state.selection)) return false;
  if (!wholeBlocks(state.selection)) return false;
  const next = stepBlocks(state.selection, direction, extend);
  if (next) {
    view.dispatch(state.tr.setSelection(next));
    const moved = view.nodeDOM(next.head > next.anchor ? next.$to.posAtIndex(next.$to.index(0) - 1, 0) : next.from);
    if (moved instanceof HTMLElement) moved.scrollIntoView({ block: "nearest" });
  }
  return true;
}

/** The blocks a key would write over: those selected whole, and an image, which stands as a block of its own. */
function overwritten(state: EditorState): BlockRun | null {
  const { selection } = state;
  if (selection instanceof NodeSelection && selection.node.type.name === "image") return targetBlocks(state);
  return wholeBlocks(selection);
}

/** Opens an empty line under those blocks and puts the caret in it; says whether there were any. */
function lineBelowBlocks(view: EditorView): boolean {
  const { schema, tr } = view.state;
  const run = overwritten(view.state);
  if (!run) return false;
  tr.insert(run.to, schema.nodes.paragraph.create());
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, run.to + 1)).scrollIntoView());
  return true;
}

/** Escape in the text selects its block. Last of all, below the bridge: a suggestion, then Zen, take Escape first. */
export const BlockEscape = Extension.create({
  name: "blockEscape",
  priority: 0,
  addKeyboardShortcuts() {
    return {
      Escape: ({ editor }) => {
        const { state, view } = editor;
        const run = wholeBlocks(state.selection) ? null : targetBlocks(state);
        if (!run) return false;
        view.dispatch(state.tr.setSelection(selectBlocks(state.doc, run.first, run.first)));
        return true;
      },
    };
  },
});

/**
 * Whole blocks from the keyboard, once Escape has selected one: the arrows go from block to block, Shift+arrows add more,
 * Enter goes back to writing. ⌘A takes the words of the block first and the page second.
 *
 * Text typed or pasted on selected blocks goes on a line of its own under them: one key pressed by mistake would otherwise
 * take the place of a whole diagram.
 */
export const BlockKeys = Extension.create({
  name: "blockKeys",
  // Above the editor's own ⌘A, arrows and Enter, and above every paste handler, which then paste into the new line.
  priority: 200,

  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin({
        key: new PluginKey("blockKeys"),
        props: {
          handleKeyDown(view, event) {
            const { state } = view;
            const mod = event.metaKey || event.ctrlKey;
            if ((event.key === "ArrowUp" || event.key === "ArrowDown") && !mod && !event.altKey) return step(editor, event.key === "ArrowUp" ? -1 : 1, event.shiftKey);
            if (event.key === "Enter" && !mod && !event.shiftKey && blockRunOf(state.selection)) {
              const { first, from, to } = blockRunOf(state.selection)!;
              const only = state.doc.child(first);
              view.dispatch(state.tr.setSelection(only.isAtom ? NodeSelection.create(state.doc, from) : Selection.near(state.doc.resolve(to - 1), -1)).scrollIntoView());
              return true;
            }
            if (event.key.toLowerCase() === "a" && mod && !event.shiftKey && !event.altKey) {
              const { $from, $to } = state.selection;
              const words = $from.parent;
              if (!$from.sameParent($to) || !words.isTextblock || words.content.size === 0) return false;
              const [start, end] = [$from.start(), $from.end()];
              if ($from.pos === start && $to.pos === end) return false;
              view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, start, end)));
              return true;
            }
            return false;
          },
          handleTextInput(view, _from, _to, text) {
            if (!overwritten(view.state)) return false;
            // A space means nothing on a selected block, and an empty line would look like a mistake.
            if (text.trim() && lineBelowBlocks(view)) view.dispatch(view.state.tr.insertText(text));
            return true;
          },
          handlePaste(view) {
            lineBelowBlocks(view);
            return false;
          },
        },
      }),
    ];
  },
});

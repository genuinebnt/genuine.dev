import { useCallback, useEffect, useState, type MouseEvent as ReactMouseEvent } from "react";
import { NodeSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/core";
import { keepsBrowserMenu, opensContextMenu } from "../../lib/editor/contextMenu";
import { holdsBlock } from "../../lib/editor/blockRange";
import { selectedBlock } from "./extensions/blockFocus";
import type { BlockMenuAt } from "./BlockMenu";

/**
 * Opening and closing the block menu. A right click on a block opens it in place of the browser's menu, except where
 * that menu is the one wanted (see `keepsBrowserMenu`).
 */
export function useBlockMenu(editor: Editor | null, column: HTMLElement | null, blockPosAt: (target: EventTarget | null) => number | null) {
  const [menu, setMenu] = useState<BlockMenuAt | null>(null);
  const close = useCallback(() => setMenu(null), []);

  /**
   * Opens the menu of the block at `pos`, hanging from the handle that was pressed, or from where the pointer or caret
   * was, which then moves with the block as the page scrolls.
   */
  const openAt = useCallback(
    (pos: number, from: DOMRect | HTMLElement) => {
      if (!editor) return;
      const view = editor.view;
      const block = view.nodeDOM(pos);
      if (!(block instanceof HTMLElement)) return;
      // Selecting the block marks it, so the menu says what it acts on; focus first, so Escape returns to the text.
      view.focus();
      // Blocks selected together stay so, and the menu acts on them all.
      if (!holdsBlock(view.state.selection, pos)) view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
      if (from instanceof HTMLElement) return setMenu({ pos, anchor: from });
      const start = block.getBoundingClientRect();
      const [dx, dy] = [from.x - start.left, from.y - start.top];
      setMenu({
        pos,
        anchor: () => {
          const now = block.getBoundingClientRect();
          return new DOMRect(now.left + dx, now.top + dy, from.width, from.height);
        },
      });
    },
    [editor],
  );

  // An edit can move the block or take it away.
  useEffect(() => {
    if (!editor) return;
    const onTransaction = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (transaction.docChanged) setMenu(null);
    };
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  }, [editor]);

  // A right press would move the caret (and on a Mac select the word) before the menu opens. This has to run on the
  // way down, ahead of the editor's own handler, which skips a press whose default is already prevented.
  useEffect(() => {
    if (!editor || !column) return;
    const onDown = (event: MouseEvent) => {
      if (opensContextMenu(event) && !keepsBrowserMenu(event, editor) && blockPosAt(event.target) !== null) event.preventDefault();
    };
    column.addEventListener("mousedown", onDown, true);
    return () => column.removeEventListener("mousedown", onDown, true);
  }, [editor, column, blockPosAt]);

  const onContextMenu = (event: ReactMouseEvent) => {
    if (!editor || keepsBrowserMenu(event.nativeEvent, editor) || event.defaultPrevented) return;
    const byKeyboard = event.button !== 2 && !event.ctrlKey;
    if (byKeyboard) {
      const block = selectedBlock(editor.state);
      if (!block) return;
      const caret = editor.view.coordsAtPos(editor.state.selection.from);
      event.preventDefault();
      openAt(block.pos, new DOMRect(caret.left, caret.top, 0, caret.bottom - caret.top));
      return;
    }
    const pos = blockPosAt(event.target);
    if (pos === null) return;
    event.preventDefault();
    openAt(pos, new DOMRect(event.clientX, event.clientY));
  };

  return { menu, openAt, close, onContextMenu };
}

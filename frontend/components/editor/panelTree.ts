import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import type { KeyboardEvent } from "react";
import type { EditorSession } from "./useEditorSession";

/**
 * Moves the cursor to a block (or selects it, when it can't hold a cursor) and shows it. `keepFocus` leaves the keys
 * where they are, for a search box that steps on with Enter.
 */
export function jumpTo(session: EditorSession, pos: number, { keepFocus = false }: { keepFocus?: boolean } = {}) {
  const { editor } = session;
  if (!editor) return;
  const node = editor.state.doc.nodeAt(pos);
  const selection = node?.isAtom
    ? NodeSelection.create(editor.state.doc, pos)
    : TextSelection.near(editor.state.doc.resolve(Math.min(pos + 1, editor.state.doc.content.size)));
  const chain = editor.chain();
  if (!keepFocus) chain.focus();
  chain
    .setMeta("addToHistory", false)
    .command(({ tr }) => {
      tr.setSelection(selection);
      return true;
    })
    .scrollIntoView()
    .run();
}

/** Up and down arrows walk a tree's rows, Home and End jump to its ends. */
export function walkTree(event: KeyboardEvent<HTMLElement>) {
  const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
  if (!keys.includes(event.key)) return;
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>(".it")];
  const at = rows.indexOf(document.activeElement as HTMLElement);
  const next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : at + (event.key === "ArrowDown" ? 1 : -1);
  const target = rows[Math.max(0, Math.min(rows.length - 1, next))];
  if (target) {
    event.preventDefault();
    target.focus();
  }
}


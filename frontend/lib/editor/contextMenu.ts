/**
 * When a right click in the page belongs to the block menu and when to the browser. The browser keeps it wherever its
 * own menu is the useful one: Shift held (the way to spelling suggestions), text selected (copy), a link, a field.
 */
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { blockRunOf } from "./blockRange";

/** A press that asks for a context menu: the right button, or Control-click on a Mac. */
export function opensContextMenu(event: Pick<MouseEvent, "button" | "ctrlKey">): boolean {
  return event.button === 2 || (event.button === 0 && event.ctrlKey && /Mac/.test(navigator.platform));
}

export function keepsBrowserMenu(event: Event & { shiftKey: boolean; pointerType?: string }, editor: Editor): boolean {
  const target = event.target;
  if (!(target instanceof Element) || !editor.view.dom.contains(target)) return true;
  // A long press on a touch screen is how text is selected there.
  if (event.shiftKey || event.pointerType === "touch") return true;
  if (target.closest("a[href], input, textarea, select")) return true;
  const { selection } = editor.state;
  // Blocks selected whole have no words picked out in them; the menu marks its block this way itself.
  return !(selection instanceof NodeSelection) && blockRunOf(selection) === null && !selection.empty;
}

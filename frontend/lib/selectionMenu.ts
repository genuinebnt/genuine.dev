/** The one menu a text selection opens, in the reader and in the editor (Refresh board 33, M346). */

export type SelectionAction = "highlight" | "note" | "ask" | "quote" | "bold" | "italic" | "link";

/** The same order everywhere, so a reader who learned it on a post finds the same buttons in the editor. */
export const SELECTION_ORDER: readonly SelectionAction[] = ["highlight", "note", "ask", "quote", "bold", "italic", "link"];

/** How many actions sit in the bar itself; the board draws four and then "⋯". */
export const SELECTION_BAR_SIZE = 4;

/**
 * Puts the available actions in the shared order and splits them into the bar and the "⋯" list.
 * An action the surface does not offer (Ask while AI is off) leaves no gap: the next one moves up.
 */
export function arrangeActions<T extends { id: SelectionAction }>(actions: readonly T[]): { bar: T[]; overflow: T[] } {
  const ordered = [...actions].sort((a, b) => SELECTION_ORDER.indexOf(a.id) - SELECTION_ORDER.indexOf(b.id));
  return { bar: ordered.slice(0, SELECTION_BAR_SIZE), overflow: ordered.slice(SELECTION_BAR_SIZE) };
}

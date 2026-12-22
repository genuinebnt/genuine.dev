import { createDocument, type JSONContent } from "@tiptap/core";
import type { EditorState, Transaction } from "@tiptap/pm/state";

/** Marks the transaction as the author's own text coming back from the Markdown view, not a version taken from elsewhere. */
export const REFILL = "refill";

/**
 * The transaction that turns the draft into `content`, a text the server holds, by replacing only the part that differs, so that
 * whatever holds a position in the rest (the caret, a proposal, an answer still being written) stays with its words. It is not
 * an edit, so it does not report an update.
 */
export function replaceBody(state: EditorState, content: JSONContent): Transaction {
  const next = createDocument(content, state.schema);
  const tr = state.tr.setMeta("preventUpdate", true);
  const start = state.doc.content.findDiffStart(next.content);
  const ends = state.doc.content.findDiffEnd(next.content);
  if (start === null || !ends) return tr;
  // Around a repeated run of text the two scans overlap; both ends move past the overlap together.
  const overlap = Math.max(0, start - Math.min(ends.a, ends.b));
  tr.replace(start, ends.a + overlap, next.slice(start, ends.b + overlap));
  // A slice that would not fit back exactly falls back to replacing everything.
  return tr.doc.eq(next) ? tr : tr.replaceWith(0, tr.doc.content.size, next.content);
}

/** The same for a text coming back from the Markdown view: not an edit now, though the author did make the changes there. */
export const refill = (state: EditorState, content: JSONContent): Transaction => replaceBody(state, content).setMeta(REFILL, true);

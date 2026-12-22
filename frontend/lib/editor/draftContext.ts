/**
 * What the assistant is told is open in the editor: which post it is, where the owner stands in it and what they have
 * selected. Without these, "shorten this" has no "this" and a tool that takes a slug has none to take.
 */

/** Where the owner is in the text. A selection of nothing is a caret. */
export type EditorPlace = {
  /** The selected words, empty for a caret. */
  selected: string;
  /** The block the caret or the start of the selection is in. */
  block: string;
  /** Which top-level block that is, counting from 1, and how many the draft has. */
  blockNumber: number;
  blockCount: number;
};

export type OpenDraft = {
  title: string;
  body: string;
  slug: string;
  status: string;
  kind: string;
  place: EditorPlace | null;
};

/** Longer than this and the text is cut: the whole draft is sent anyway, so the place only has to be findable in it. */
const SELECTION_CHARS = 1500;
const BLOCK_CHARS = 400;

const cut = (text: string, limit: number) => (text.length > limit ? `${text.slice(0, limit)}…` : text);

/** The place as one short paragraph for the model, or nothing when the editor has no caret yet. */
function describePlace(place: EditorPlace): string {
  const where = `block ${place.blockNumber} of ${place.blockCount}`;
  const block = cut(place.block.trim(), BLOCK_CHARS);
  if (place.selected.trim()) return `Selected (in ${where}): "${cut(place.selected.trim(), SELECTION_CHARS)}"`;
  return block ? `Cursor is in ${where}: "${block}"` : `Cursor is in ${where}, an empty block`;
}

/** The context sent with every message: the facts about the post, where the owner is, then the draft itself. */
export function draftAsContext(draft: OpenDraft): string {
  const facts = [
    draft.slug ? `slug: ${draft.slug}` : "not saved yet, no slug",
    draft.status && `status: ${draft.status}`,
    draft.kind && `kind: ${draft.kind}`,
  ].filter(Boolean);
  const lines = [`Title: ${draft.title}`, `(${facts.join(", ")})`];
  if (draft.place) lines.push(describePlace(draft.place));
  return `${lines.join("\n")}\n\n${draft.body}`;
}

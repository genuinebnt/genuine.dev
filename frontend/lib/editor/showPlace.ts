import type { Node } from "@tiptap/pm/model";
import { findMatches } from "./find";

/** A link to a post that opens on `words`: some of its text, or the address of a picture in it. */
export const placeHref = (slug: string, words: string) => `/admin/edit/${slug}?show=${encodeURIComponent(words)}`;

/** Where the open document shows `words`: a block, or a range of its text when `to` is set. Null when it does not. */
export function placeOf(doc: Node, words: string): { pos: number; to?: number } | null {
  if (!words) return null;
  let block: number | null = null;
  doc.descendants((node, pos) => {
    if (block === null && Object.values(node.attrs).some((value) => value === words)) block = pos;
    return block === null;
  });
  if (block !== null) return { pos: block };
  const [match] = findMatches(doc, { query: words, caseSensitive: true, wholeWord: false, regex: false }).matches;
  if (!match) return null;
  return match.source ? { pos: match.from } : { pos: match.from, to: match.to };
}

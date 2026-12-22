/** The blocks whose text is code, and how the code window reads and writes it. */
import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

/** Whether a block's text can be opened in the code window: code, and any directive written as its source. */
export const hasCodeWindow = (node: Node): boolean => node.type.name === "codeBlock" || (node.type.name === "directive" && node.attrs.name !== "codebase");

/** The block's code: a directive's whole source, or what is between a code block's fences. */
export const codeOf = (node: Node): string => (node.type.name === "codeBlock" ? node.textContent : String(node.attrs.source ?? ""));

/** Puts `text` into the block at `pos`. In a code block only what changed is replaced, so marks and other people's cursors stay put. */
export function writeCode(tr: Transaction, pos: number, node: Node, text: string) {
  if (node.type.name !== "codeBlock") return void tr.setNodeMarkup(pos, undefined, { ...node.attrs, source: text });
  const was = node.textContent;
  let start = 0;
  while (start < was.length && start < text.length && was[start] === text[start]) start += 1;
  let tail = 0;
  while (tail < was.length - start && tail < text.length - start && was[was.length - 1 - tail] === text[text.length - 1 - tail]) tail += 1;
  const added = text.slice(start, text.length - tail);
  const [from, to] = [pos + 1 + start, pos + 1 + was.length - tail];
  if (added) tr.replaceWith(from, to, tr.doc.type.schema.text(added));
  else if (to > from) tr.delete(from, to);
}

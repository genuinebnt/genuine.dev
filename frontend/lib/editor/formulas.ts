/**
 * `$…$` and `$$…$$` in the editor's document. A formula stays text there, exactly as it is saved, so searching, asking and
 * comparing see what the author wrote; the editor draws over it (`extensions/formulas.ts`).
 */

import type { Node } from "@tiptap/pm/model";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";
import { rendererIfLoaded } from "./renderWasm";

/** A formula in the document, its dollars included in the range. */
export type Formula = { from: number; to: number; tex: string; display: boolean };

/** Finds the formulas of a stretch of text. */
export type FindFormulas = (text: string) => [number, number][];

/** By the renderer's own rule. The editor mounts only once it has loaded. */
const byRenderer: FindFormulas = (text) => rendererIfLoaded()?.formulas(text) ?? [];

/** Marks whose text Markdown does not read. */
const VERBATIM = ["code", "wikilink"];

const NONE: Formula[] = [];
// A text node never changes, and an edit makes only the ones it touches anew.
const found = new WeakMap<Node, Formula[]>();

/** The formulas of one text node, counted from its start, which is as far as one can reach: bold or a link starting inside it would end it. */
export function formulasInText(node: Node, find: FindFormulas = byRenderer): Formula[] {
  const text = node.text ?? "";
  if (text.indexOf("$") === text.lastIndexOf("$") || node.marks.some((mark) => VERBATIM.includes(mark.type.name))) return NONE;
  let formulas = found.get(node);
  if (!formulas) {
    formulas = find(text).map(([from, to]) => {
      const dollars = text.startsWith("$$", from) ? 2 : 1;
      return { from, to, tex: text.slice(from + dollars, to - dollars), display: dollars === 2 };
    });
    found.set(node, formulas);
  }
  return formulas;
}

export function formulasIn(doc: Node, find: FindFormulas = byRenderer): Formula[] {
  const formulas: Formula[] = [];
  doc.descendants((node, pos) => {
    if (node.type.spec.code) return false;
    if (node.isText) for (const formula of formulasInText(node, find)) formulas.push({ ...formula, from: pos + formula.from, to: pos + formula.to });
    return true;
  });
  return formulas;
}

/** How `tex` is written in the text, or `null` when no formula can hold it (a backtick, a backslash at the end). A dollar in it is escaped. */
export function writtenFormula(tex: string, display: boolean, find: FindFormulas = byRenderer): string | null {
  const dollars = display ? "$$" : "$";
  const written = `${dollars}${tex.trim().replace(/\\.|\$/g, (part) => (part === "$" ? "\\$" : part))}${dollars}`;
  const [range, ...more] = find(written);
  return range && more.length === 0 && range[0] === 0 && range[1] === written.length ? written : null;
}

/**
 * Takes the formula out of its sentence and gives it a line of its own, as a `:::math` block between what stood before it and
 * what stood after. `null` where only words can stand, such as a list item.
 */
export function onItsOwnLine(tr: Transaction, { from, to, tex }: Formula): Transaction | null {
  const $from = tr.doc.resolve(from);
  const { paragraph, directive } = tr.doc.type.schema.nodes;
  if ($from.depth !== 1 || $from.parent.type !== paragraph) return null;
  const text = (start: number, end: number) => tr.doc.textBetween(start, end, undefined, "\ufffc");
  let [left, right] = [from, to];
  while (left > $from.start() && /\s/.test(text(left - 1, left))) left -= 1;
  while (right < $from.end() && /\s/.test(text(right, right + 1))) right += 1;
  const sentence = $from.parent.content;
  const before = sentence.cut(0, left - $from.start());
  const after = sentence.cut(right - $from.start());
  const blocks = [
    ...(before.size > 0 ? [paragraph.create(null, before)] : []),
    directive.create({ name: "math", source: `:::math\n${tex.trim()}\n:::` }),
    ...(after.size > 0 ? [paragraph.create(null, after)] : []),
  ];
  return tr.replaceWith($from.before(), $from.after(), blocks).setSelection(NodeSelection.create(tr.doc, $from.before() + (before.size > 0 ? before.size + 2 : 0)));
}

/** Whether the text before the cursor has opened a formula that is not closed yet. A price does not open one. */
export const inOpenFormula = (before: string): boolean => /(?:^|[^\p{L}\p{N}$\\])\${1,2}[^\s\d$](?:[^$\\]|\\.)*$/u.test(before);

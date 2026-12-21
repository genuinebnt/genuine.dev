/**
 * Mapping a selection in the Markdown view's textarea to something the assistant can safely rewrite (AGENT-PLAN §64.1 S8).
 * The text is split into the document's top-level blocks (each serialised by the codec and found in order in the text), so a
 * selection that touches a fence or a directive is widened to the whole block instead of cutting it in half. No editor and
 * no DOM here: the offsets and block kinds go in, a range comes out.
 */

export type BlockSpan = { from: number; to: number; kind: string };

/** What the selection becomes: the range an action works on, and whether it was widened to whole blocks. */
export type MappedSelection = { from: number; to: number; whole: boolean };

/** Block kinds whose words can be rewritten in part: the text between two marks of a paragraph or heading. */
const PARTIAL_KINDS = new Set(["paragraph", "heading"]);

/**
 * Where each block sits in `markdown`: `blocks` are the codec's Markdown for each top-level block, in order. `null` when one
 * does not appear verbatim (the codec rewrites some spellings), because then the offsets could name the wrong block.
 */
export function blockSpans(markdown: string, blocks: { source: string; kind: string }[]): BlockSpan[] | null {
  const spans: BlockSpan[] = [];
  let cursor = 0;
  for (const block of blocks) {
    const source = block.source.trim();
    if (!source) continue;
    const found = markdown.indexOf(source, cursor);
    if (found < 0) return null;
    spans.push({ from: found, to: found + source.length, kind: block.kind });
    cursor = found + source.length;
  }
  return spans;
}

/**
 * The range to act on for a selection of `start` to `end`: the exact words when they sit inside one paragraph or heading,
 * otherwise the whole blocks the selection touches. `null` for a caret, or a selection in the blank lines between blocks.
 */
export function mapSelection(markdown: string, spans: BlockSpan[], start: number, end: number): MappedSelection | null {
  const from = Math.min(start, end);
  const to = Math.max(start, end);
  const words = markdown.slice(from, to);
  if (!words.trim()) return null;
  const touched = spans.filter((span) => span.from < to && span.to > from);
  if (touched.length === 0) return null;
  if (touched.length === 1 && PARTIAL_KINDS.has(touched[0].kind)) {
    const lead = words.length - words.trimStart().length;
    const trail = words.length - words.trimEnd().length;
    return { from: from + lead, to: to - trail, whole: false };
  }
  return { from: touched[0].from, to: touched[touched.length - 1].to, whole: true };
}

/** `text` with `from` to `to` replaced: one edit, as the textarea would make it. */
export function splice(text: string, from: number, to: number, replacement: string): string {
  return text.slice(0, from) + replacement + text.slice(to);
}

import { locateQuote, type Highlight } from "../../lib/highlights";

/** The blocks a highlight can live in; one highlight never spans two. */
const BLOCKS = "p, li, h2, h3, h4, blockquote, td, dd, figcaption";
const MARK = "mark[data-hl]";

export function articleBlocks(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(BLOCKS)];
}

/** How many characters of `block`'s text come before (`node`, `offset`). */
function textOffset(block: HTMLElement, node: Node, offset: number): number {
  const before = document.createRange();
  before.selectNodeContents(block);
  before.setEnd(node, offset);
  return before.toString().length;
}

export type Selected = { block: number; offset: number; quote: string; range: Range };

/** The reader's selection, when it is non-empty and inside one block of the article. */
export function selectionInArticle(root: HTMLElement): Selected | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const blockOf = (node: Node) => (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>(BLOCKS) ?? null;
  const block = blockOf(range.startContainer);
  if (!block || !root.contains(block) || blockOf(range.endContainer) !== block) return null;
  const start = textOffset(block, range.startContainer, range.startOffset);
  const end = textOffset(block, range.endContainer, range.endOffset);
  const quote = (block.textContent ?? "").slice(start, end);
  if (!quote.trim()) return null;
  return { block: articleBlocks(root).indexOf(block), offset: start, quote, range };
}

/** Wraps characters [start, end) of `block` in marks, one per text node they cross. */
function wrap(block: HTMLElement, start: number, end: number, highlight: Highlight) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const pieces: { node: Text; from: number; to: number }[] = [];
  let seen = 0;
  for (let node = walker.nextNode() as Text | null; node && seen < end; node = walker.nextNode() as Text | null) {
    const length = node.data.length;
    const from = Math.max(start - seen, 0);
    const to = Math.min(end - seen, length);
    if (from < to) pieces.push({ node, from, to });
    seen += length;
  }
  for (const { node, from, to } of pieces) {
    const middle = node.splitText(from);
    middle.splitText(to - from);
    const mark = document.createElement("mark");
    mark.className = `hl hl-${highlight.colour}`;
    mark.dataset.hl = highlight.id;
    if (highlight.note) mark.dataset.note = "";
    middle.replaceWith(mark);
    mark.append(middle);
  }
}

/**
 * Draws `highlights` into the article, replacing what was drawn before. Returns the ids
 * whose quote this version of the page no longer has.
 */
export function drawHighlights(root: HTMLElement, highlights: Highlight[]): Set<string> {
  for (const mark of root.querySelectorAll(MARK)) mark.replaceWith(...mark.childNodes);
  root.normalize();
  const blocks = articleBlocks(root);
  const missing = new Set<string>();
  for (const h of highlights) {
    const block = blocks[h.block];
    const at = block ? locateQuote(block.textContent ?? "", h.quote, h.offset) : -1;
    if (at === -1) missing.add(h.id);
    else wrap(block, at, at + h.quote.length, h);
  }
  return missing;
}

/** The stretch of the article that highlight `id` is drawn over, or null when it is not drawn. */
export function markedText(root: HTMLElement, id: string): Range | null {
  const marks = [...root.querySelectorAll<HTMLElement>(MARK)].filter((mark) => mark.dataset.hl === id);
  if (marks.length === 0) return null;
  const range = document.createRange();
  range.setStart(marks[0], 0);
  range.setEndAfter(marks[marks.length - 1]);
  return range;
}

/** A link that opens the page scrolled to the quote (a text fragment). */
export function quoteUrl(href: string, quote: string): string {
  const url = new URL(href, window.location.origin);
  url.hash = `:~:text=${encodeURIComponent(quote.trim())}`;
  return url.toString();
}

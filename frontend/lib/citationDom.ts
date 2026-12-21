/**
 * Puts a small mark [n] after each sentence a reference is tied to (AGENT-PLAN §65.1, R3), by finding the
 * reference's text-quote anchor again in the rendered article. A sentence that was rewritten is simply not
 * found, so its mark is absent and the reference stays in the list. The reader never edits the article's own
 * markup: marks are added after it is on screen and taken away on `undo`.
 */
import { locateQuote, type TextQuote } from "./textQuote";
import type { Reference } from "./references";

export interface Citation {
  /** The reference's number in "Sources and further reading". */
  number: number;
  title: string;
  cite: TextQuote;
}

/** The citations of the references that are tied to a sentence, numbered as the list numbers them. */
export function citationsOf(references: Reference[]): Citation[] {
  return references.flatMap((reference, index) => (reference.cite ? [{ number: index + 1, title: reference.title, cite: reference.cite }] : []));
}

const BLOCK = "p, li, h1, h2, h3, h4, h5, h6, td, th, figcaption, dt, dd, summary";
const SKIP = "pre, svg, math, script, style, button, sup.cite";

interface Block {
  nodes: Text[];
  text: string;
}

/** The article's text grouped by the paragraph, list item, heading or cell it is in, in reading order. */
export function textBlocks(root: HTMLElement): Block[] {
  const groups = new Map<Element, Text[]>();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    const owner = text.parentElement?.closest(BLOCK) ?? root;
    groups.set(owner, [...(groups.get(owner) ?? []), text]);
  }
  return [...groups.values()].map((nodes) => ({ nodes, text: nodes.map((node) => node.data).join("") }));
}

/** The point just after character `end` of a block: inside its text node, or after the link it ends in. */
function markPoint(block: Block, end: number): Range {
  let before = 0;
  const range = document.createRange();
  for (const node of block.nodes) {
    if (end <= before + node.length) {
      range.setStart(node, end - before);
      break;
    }
    before += node.length;
  }
  range.collapse(true);
  // A mark inside a link would be a link in a link.
  const link = range.startContainer.parentElement?.closest("a");
  if (link) range.setStartAfter(link);
  // Two sources for one sentence read [1][2], in list order.
  for (;;) {
    const { startContainer: at, startOffset: offset } = range;
    const next = at.nodeType === Node.TEXT_NODE ? (offset === (at as Text).length ? at.nextSibling : null) : at.childNodes[offset];
    if (!(next instanceof HTMLElement) || !next.matches("sup.cite")) break;
    range.setStartAfter(next);
  }
  return range;
}

function markFor(citation: Citation, setRow: (number: number, on: boolean) => void): HTMLElement {
  const sup = document.createElement("sup");
  sup.className = "cite";
  const link = document.createElement("a");
  link.href = `#ref-${citation.number}`;
  link.textContent = `[${citation.number}]`;
  link.setAttribute("aria-label", `Source ${citation.number}: ${citation.title}`);
  const light = () => setRow(citation.number, true);
  const dim = () => setRow(citation.number, false);
  sup.addEventListener("mouseenter", light);
  sup.addEventListener("mouseleave", dim);
  link.addEventListener("focus", light);
  link.addEventListener("blur", dim);
  sup.append(link);
  return sup;
}

/** Lights or dims a row of the sources list. */
function lightRow(number: number, on: boolean) {
  document.getElementById(`ref-${number}`)?.classList.toggle("on", on);
}

/**
 * Adds a mark for every citation whose sentence is still in the article, and says which were found. Citations
 * are placed one after another, re-reading the article each time, because an earlier mark changes its text nodes.
 */
export function placeCitationMarks(root: HTMLElement, citations: Citation[]): { found: number[]; undo: () => void } {
  const marks: HTMLElement[] = [];
  const found: number[] = [];
  for (const citation of citations) {
    const blocks = textBlocks(root);
    const where = locateQuote(blocks.map((block) => block.text), citation.cite);
    if (!where) continue;
    const mark = markFor(citation, lightRow);
    markPoint(blocks[where.block], where.end).insertNode(mark);
    marks.push(mark);
    found.push(citation.number);
  }
  return {
    found,
    undo: () => {
      for (const mark of marks) {
        const parent = mark.parentNode;
        mark.remove();
        parent?.normalize();
        lightRow(Number(mark.querySelector("a")?.getAttribute("href")?.slice(5)), false);
      }
    },
  };
}

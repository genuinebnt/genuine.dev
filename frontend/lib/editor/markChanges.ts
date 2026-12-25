import { diffLines } from "./codeResults";
import { diffWords } from "./wordDiff";

/** Marks in a version what another one does not have: words in rendered text, lines in code. */

const BLOCKS = "p, li, h1, h2, h3, h4, h5, h6, blockquote, td, th, div, figcaption, dt, dd";
type Piece = { node: Text; start: number; end: number };

/** The text of `root` as one string, with a line between its blocks, and where each text node stands in it. */
function read(root: HTMLElement): { text: string; pieces: Piece[] } {
  const pieces: Piece[] = [];
  let text = "";
  let block: Element | null = null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (!node.data.trim() && !node.data.includes(" ")) continue;
    const own = node.parentElement?.closest(BLOCKS) ?? null;
    if (text && own !== block && !/\s$/.test(text)) text += "\n";
    block = own;
    pieces.push({ node, start: text.length, end: text.length + node.data.length });
    text += node.data;
  }
  return { text, pieces };
}

/** Under this share of kept words two texts have too little in common for marks to help; both would be all colour. */
const ENOUGH_SHARED = 0.25;
const count = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Marks in `now` the words `before` does not have, and with `showsGone` puts the ones it lost where they stood. */
export function markWords(now: HTMLElement, before: HTMLElement, showsGone: boolean): void {
  const pages = [read(now), read(before)];
  const { pieces } = pages[0];
  // A word that ends its line is the same word as one in the middle of it, so every space reads alike and one closes the text.
  const [text, was] = pages.map((page) => `${page.text.replace(/\s/g, " ")} `);
  const ops = diffWords(was, text);
  const kept = ops.reduce((sum, { op, text: words }) => sum + (op === "keep" ? count(words) : 0), 0);
  if (kept < ENOUGH_SHARED * Math.min(count(was), count(text))) return;

  // From the end, so that a node that is split keeps its place for what comes before.
  let end = text.length;
  for (const { op, text: words } of ops.toReversed()) {
    if (op === "del") {
      if (showsGone && words.trim()) putGone(pieces, end, words);
      continue;
    }
    const start = end - words.length;
    if (op === "ins") wrap(pieces, start, start + words.trimEnd().length);
    end = start;
  }
}

function wrap(pieces: Piece[], from: number, to: number): void {
  for (const piece of pieces.toReversed()) {
    const [start, end] = [Math.max(from, piece.start), Math.min(to, piece.end)];
    if (start >= end) continue;
    const { node } = piece;
    if (end < piece.end) node.splitText(end - piece.start);
    const marked = start > piece.start ? node.splitText(start - piece.start) : node;
    const mark = document.createElement("ins");
    marked.replaceWith(mark);
    mark.append(marked);
    // What is left of the node is still at the start of the piece.
    if (marked === node) piece.end = piece.start;
    else piece.end = start;
  }
}

function putGone(pieces: Piece[], at: number, words: string): void {
  const piece = pieces.find(({ start, end }) => at >= start && at < end) ?? pieces.findLast(({ start }) => start <= at) ?? pieces[0];
  const mark = document.createElement("del");
  mark.textContent = words.trim().replace(/\s+/g, " ");
  if (!piece) return;
  const { node, start, end } = piece;
  if (at >= end) {
    const last = node.parentElement?.tagName === "INS" ? node.parentElement : node;
    return /\s$/.test(node.data) ? last.after(mark, " ") : last.after(" ", mark);
  }
  const rest = at > start ? node.splitText(at - start) : node;
  rest.before(mark, " ");
}

const bodyOf = (block: string) => block.split("\n").slice(1, -1).join("\n");

/** A code block with the lines `before` does not have marked, and with `showsGone` the ones it lost between them. Both are fenced Markdown. */
export function markLines(now: string, before: string, showsGone: boolean): string {
  const lines = diffLines(bodyOf(before), bodyOf(now)).filter(({ op }) => showsGone || op !== "del");
  const numbers = (op: "del" | "ins") => lines.flatMap((line, index) => (line.op === op ? [index + 1] : [])).join(",");
  const marks = (["del", "ins"] as const).map((op) => (numbers(op) ? ` ${op}="${numbers(op)}"` : "")).join("");
  const all = now.split("\n");
  return [`${all[0]}${marks}`, ...lines.map(({ text }) => text), all.at(-1)].join("\n");
}

/** The lines of `now`, counted from 1, that `before` does not have. */
export function newLines(now: string, before: string): Set<number> {
  let line = 0;
  const found = new Set<number>();
  for (const { op } of diffLines(before, now)) {
    if (op === "del") continue;
    line += 1;
    if (op === "ins") found.add(line);
  }
  return found;
}

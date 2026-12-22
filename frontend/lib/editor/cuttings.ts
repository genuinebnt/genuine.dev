/**
 * What was cut from a draft (EditorRoom board, section 3): works out, from the document before and after, which paragraphs and
 * blocks left the page, whether their words are back, and where they stood. No model, no editor: plain documents in, plain
 * answers out.
 */

import type { Fragment, Node } from "@tiptap/pm/model";
import { describeBlock } from "./blocks";

/** A shorter paragraph is an edit, not a cutting. */
export const MIN_CUT_WORDS = 12;
/** How much of the block it followed a cutting remembers: enough to find it again. */
const AFTER_CHARS = 120;
const SECTION_CHARS = 200;
/** The most of a cutting its card is given; the card shows three lines of it. */
const PREVIEW_CHARS = 320;
/** A block that kept this share of its words was edited, not cut. */
const EDITED_SHARE = 0.35;
/** A sentence whose words are half gone from the shorter text was dropped, not reworded. */
const REWORDED_SHARE = 0.5;
/** Blocks that are words: below `MIN_CUT_WORDS` they are not worth keeping. Everything else (code, pictures, figures) always is. */
const PROSE = new Set(["paragraph", "heading", "bulletList", "orderedList", "taskList", "blockquote"]);

/** Neighbouring blocks that left the page together, and where they stood. */
export type Cut = { blocks: Node[]; section: string; after: string };

const childrenOf = (doc: Node): Node[] => {
  const nodes: Node[] = [];
  doc.forEach((node) => nodes.push(node));
  return nodes;
};

const wordless = (node: Node) => node.textContent.trim() === "";
/** A picture stands in a paragraph of its own, so a paragraph without words may still hold something. */
function holdsPicture(node: Node): boolean {
  let found = false;
  node.descendants((child) => {
    found ||= child.type.name === "image";
    return !found;
  });
  return found;
}
const isEmpty = (node: Node) => PROSE.has(node.type.name) && wordless(node) && !holdsPicture(node);
/** Kept only when there is enough of it. */
const isProse = (node: Node) => PROSE.has(node.type.name) && !holdsPicture(node);
const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean);
export const countWords = (blocks: Node[]) => blocks.reduce((total, block) => total + wordsIn(block.textBetween(0, block.content.size, " ", " ")).length, 0);

/** What makes two blocks the same block: its kind and words, or all of it when it has no words (a picture). */
const keyOf = (node: Node) => `${node.type.name}\n${node.textContent.trim() || JSON.stringify(node.toJSON())}`;

/** Whether two runs of blocks say the same. */
export const sameBlocks = (a: Node[], b: Node[]) => a.length === b.length && a.every((block, index) => keyOf(block) === keyOf(b[index]));

/** The words that carry a sentence; short ones are shared by any two paragraphs. A text of short words keeps them all. */
function tellingWords(text: string): string[] {
  const all = wordsIn(text.toLowerCase());
  const long = all.filter((word) => word.length >= 4);
  return long.length >= 3 ? long : all;
}

/** The share of `text`'s words that `pool` still holds, each counted as often as it occurs. */
function sharedWords(text: string, pool: string): number {
  const wanted = tellingWords(text);
  if (wanted.length === 0) return 0;
  const left = new Map<string, number>();
  for (const word of wordsIn(pool.toLowerCase())) left.set(word, (left.get(word) ?? 0) + 1);
  let found = 0;
  for (const word of wanted) {
    const count = left.get(word) ?? 0;
    if (count === 0) continue;
    left.set(word, count - 1);
    found += 1;
  }
  return found / wanted.length;
}

/** Where something stood that came after the blocks `above`. */
export function placeUnder(above: Node[]): Pick<Cut, "section" | "after"> {
  return {
    section: above.findLast((block) => block.type.name === "heading")?.textContent.trim().slice(0, SECTION_CHARS) ?? "",
    after: above.at(-1)?.textContent.trim().slice(0, AFTER_CHARS) ?? "",
  };
}

/** The blocks that left the page between two states of the document. An edited, moved, split, joined or restyled block did not leave. */
export function cutBetween(before: Node, after: Node): Cut[] {
  const old = childrenOf(before);
  const now = childrenOf(after);
  let start = 0;
  while (start < old.length && start < now.length && old[start].eq(now[start])) start += 1;
  let end = 0;
  while (end < old.length - start && end < now.length - start && old[old.length - 1 - end].eq(now[now.length - 1 - end])) end += 1;
  const from = old.slice(start, old.length - end);
  if (from.length === 0) return [];

  const waiting = new Map<string, number>();
  const into = now.slice(start, now.length - end);
  for (const block of into) waiting.set(keyOf(block), (waiting.get(keyOf(block)) ?? 0) + 1);
  const moved = from.map((block) => {
    const count = waiting.get(keyOf(block)) ?? 0;
    if (count > 0) waiting.set(keyOf(block), count - 1);
    return count > 0;
  });
  const fresh = into.filter((block) => {
    const count = waiting.get(keyOf(block)) ?? 0;
    if (count > 0) waiting.set(keyOf(block), count - 1);
    return count > 0;
  });
  const pool = fresh.map((block) => block.textContent).join(" ");
  const left = (block: Node, at: number): boolean => {
    if (moved[at]) return false;
    if (isEmpty(block)) return true;
    // A picture with a new caption or size is the same picture.
    if (wordless(block)) return !fresh.some((other) => other.type === block.type && wordless(other) && !isEmpty(other));
    return sharedWords(block.textContent, pool) < EDITED_SHARE;
  };

  const cuts: Cut[] = [];
  let run: Node[] = [];
  const close = (until: number) => {
    const first = start + until - run.length;
    while (run.length > 0 && isEmpty(run[run.length - 1])) run.pop();
    let lead = 0;
    while (lead < run.length && isEmpty(run[lead])) lead += 1;
    const blocks = run.slice(lead);
    run = [];
    if (blocks.length === 0) return;
    if (blocks.every(isProse) && countWords(blocks) < MIN_CUT_WORDS) return;
    const above = old.slice(0, first + lead).filter((block) => !isEmpty(block));
    cuts.push({ blocks, ...placeUnder(above) });
  };
  from.forEach((block, at) => {
    if (left(block, at)) run.push(block);
    else close(at);
  });
  close(from.length);
  return cuts;
}

/**
 * Answers whether every one of some blocks is on the page: undone, moved, pasted or put back. Words may stand inside a longer
 * paragraph. The page is read once, for any number of questions.
 */
export function onPage(doc: Node): (blocks: Node[]) => boolean {
  const page = childrenOf(doc);
  const keys = new Set(page.map(keyOf));
  const texts = page.map((block) => block.textContent);
  const stands = (block: Node) => keys.has(keyOf(block)) || (block.type.name === "paragraph" && !wordless(block) && texts.some((text) => text.includes(block.textContent.trim())));
  return (blocks) => blocks.filter((block) => !isEmpty(block)).every(stands);
}

/** A cutting in one line: its words, without the heading above them, or what it is when it has none worth showing. */
export function previewOf(blocks: Node[]): string {
  const prose = blocks.filter((block) => isProse(block) && !wordless(block));
  const body = prose.filter((block) => block.type.name !== "heading");
  const said = (body.length > 0 ? body : prose).map((block) => block.textBetween(0, block.content.size, " ", " ").trim());
  if (said.length > 0) return said.join(" ").slice(0, PREVIEW_CHARS);
  const [first] = blocks;
  if (!first) return "";
  const { code, name, label, detail } = describeBlock(first);
  if (first.type.name === "codeBlock") {
    const lines = first.textContent.split("\n").length;
    return `A code block, ${lines} ${lines === 1 ? "line" : "lines"}${detail ? ` · ${detail}` : ""}`;
  }
  if (code === "IMG") return `A picture · ${label}`;
  return label && label !== name ? `${name} · ${label}` : name;
}

/**
 * Where a cutting goes back: after the block it followed, else at the end of its section. `null` when the section is gone and
 * so is that block, and then only the author can say where.
 */
export function placeFor(doc: Node, { section, after }: Pick<Cut, "section" | "after">): number | null {
  const blocks: { node: Node; pos: number; heading: boolean; text: string }[] = [];
  doc.forEach((node, pos) => blocks.push({ node, pos, heading: node.type.name === "heading", text: node.textContent.trim() }));
  const isAfter = (block: (typeof blocks)[number]) => after !== "" && block.text.slice(0, AFTER_CHARS) === after;
  const end = (block: (typeof blocks)[number]) => block.pos + block.node.nodeSize;

  const heading = section === "" ? -1 : blocks.findIndex((block) => block.heading && block.text.slice(0, SECTION_CHARS) === section);
  if (section !== "" && heading < 0) {
    const neighbour = blocks.find(isAfter);
    return neighbour ? end(neighbour) : null;
  }
  const first = heading < 0 ? 0 : heading;
  let last = first;
  while (last < blocks.length && (last === heading || !blocks[last].heading)) last += 1;
  const range = blocks.slice(first, last);
  const neighbour = range.find(isAfter);
  if (neighbour) return end(neighbour);
  if (after === "" && section === "") return 0;
  return range.length > 0 ? end(range[range.length - 1]) : 0;
}

/** The sentences of a paragraph that a shorter version of it dropped, as the parts of `content` they stood in; neighbours are one part. */
export function droppedSentences(content: Fragment, kept: string): { from: number; to: number }[] {
  const text = content.textBetween(0, content.size, undefined, "\ufffc");
  const parts: { from: number; to: number }[] = [];
  let from = 0;
  for (const match of text.matchAll(/[.!?]["”’)]*\s+(?=\S)|$/g)) {
    const to = match.index + match[0].length;
    if (to > from) parts.push({ from, to });
    from = to;
  }
  const dropped = parts.filter((part) => text.slice(part.from, part.to).trim() !== "" && sharedWords(text.slice(part.from, part.to), kept) < REWORDED_SHARE);
  return dropped.reduce<typeof parts>((joined, part) => {
    const last = joined.at(-1);
    if (last?.to === part.from) return [...joined.slice(0, -1), { from: last.from, to: part.to }];
    return [...joined, part];
  }, []);
}

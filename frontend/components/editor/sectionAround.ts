import type { Node } from "@tiptap/pm/model";
import type { Renderer as MarkdownRenderer } from "../../lib/editor/renderWasm";
import type { Around } from "./extensions/bridge";
import { markdownBetween } from "./draftMarkdown";

/** A section with less text than this says too little about a figure on its own, so the one before it goes along. */
const ENOUGH = 700;

/** The first line of a block, which for a figure holds its caption: `chart "p99 latency" ms`. */
const openingOf = (node: Node) => String(node.attrs.source ?? "").split("\n", 1)[0].replace(/^:+/, "").trim();
const isHeading = (node: Node) => node.type.name === "heading";

/**
 * What a model reads around the figure at `pos`: the headings of the post and where among them the figure stands, what the other figures
 * show, and the whole section it is in. `section` is that section alone, without what was put before a short one. Two paragraphs on either side do not say what a figure is for.
 */
export function sectionAround(doc: Node, renderer: MarkdownRenderer, pos: number): Around & { section: string } {
  const index = doc.resolve(pos).index(0);
  const blocks: { node: Node; from: number }[] = [];
  doc.forEach((node, from) => blocks.push({ node, from }));
  const figure = blocks[index];

  let start = index;
  while (start > 0 && (!isHeading(blocks[start].node) || doc.textBetween(blocks[start].from, figure.from, "\n").length < ENOUGH)) start -= 1;
  const next = blocks.findIndex(({ node }, at) => at > index && isHeading(node));
  const end = next < 0 ? doc.content.size : blocks[next].from;

  const headings = blocks.filter(({ node }) => isHeading(node));
  const under = headings.filter(({ from }) => from < figure.from).at(-1);
  const others = blocks.filter(({ node }, at) => at !== index && node.type.name === "directive" && openingOf(node)).map(({ node }) => openingOf(node));
  const overview = [
    headings.length > 0 ? `The headings of the post, in order: ${headings.map(({ node }) => node.textContent).join(" · ")}.` : "",
    under ? `The figure is under “${under.node.textContent}”.` : "",
    others.length > 0 ? `The other blocks of the post, which this figure need not repeat: ${others.join(" · ")}.` : "",
  ].filter(Boolean);
  const before = markdownBetween(doc, renderer, blocks[start].from, figure.from);
  const after = markdownBetween(doc, renderer, figure.from + figure.node.nodeSize, end);
  const own = markdownBetween(doc, renderer, under?.from ?? 0, figure.from);
  return { before: [...overview, "", before].join("\n").trim(), after, isSection: true, section: `${own}\n\n[The figure stands here: ${openingOf(figure.node)}]\n\n${after}`.trim() };
}

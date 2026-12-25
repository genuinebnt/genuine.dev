/**
 * Prose that would read better as one of the site's blocks (AGENT-PLAN §34 W10), found by cheap rules. Nothing here asks a model: a
 * rule only offers, the model then writes the block and the author decides on the card's before-and-after. At most three are
 * offered for a post, and one the author turns down ("never") is remembered with the style warnings they ignore.
 */
import type { Node } from "@tiptap/pm/model";
import { MAKE_BLOCK_OPTIONS, makeBlockInstruction } from "./compose";
import { ignoreIdAt } from "./ignoredIssues";

export type Upgrade = {
  /** The dismissal key: the kind of block and the words it starts with. */
  key: string;
  directive: "steps" | "tabs" | "matrix" | "accordion" | "callout" | "aside";
  from: number;
  to: number;
  title: string;
  detail: string;
};

export const MAX_UPGRADES = 3;

type Block = { node: Node; from: number; to: number; text: string };

const SEQUENCE_WORD = /^(?:first|second|third|fourth|then|next|after that|afterwards|finally|lastly|step \d+)\b/i;
const CONTRASTS = /\b(?:whereas|versus|vs\.?|compared (?:to|with)|in contrast|on the other hand|as opposed to)(?![\w])/gi;
const WARNING = /^(?:warning|caution|important|danger|beware|be careful|careful|note)\s*[:!]/i;
const DEFINITION = /^(?:definition\s*:|an? [\w-]+(?: [\w-]+){0,2} is (?:an?|the) )/i;
const SHORT_WARNING = 400;
const SHORT_DEFINITION = 240;

function topLevel(doc: Node): Block[] {
  const blocks: Block[] = [];
  doc.forEach((node, offset) => blocks.push({ node, from: offset, to: offset + node.nodeSize, text: node.textContent.trim() }));
  return blocks;
}

const isParagraph = (block: Block | undefined) => block?.node.type.name === "paragraph";
const isCode = (block: Block | undefined) => block?.node.type.name === "codeBlock";

/** The blocks from `start` for as long as `more` holds, as one range. */
function run(blocks: Block[], start: number, more: (block: Block, index: number) => boolean): Block[] {
  let end = start;
  while (end < blocks.length && more(blocks[end], end)) end += 1;
  return blocks.slice(start, end);
}

type Found = { directive: Upgrade["directive"]; blocks: Block[]; title: string; detail: string };

function sequence(blocks: Block[], at: number): Found | null {
  const found = run(blocks, at, (block) => isParagraph(block) && SEQUENCE_WORD.test(block.text));
  return found.length >= 3 ? { directive: "steps", blocks: found, title: "This could be numbered steps", detail: `${found.length} paragraphs in order` } : null;
}

/** A numbered list where an item holds more than its line (code, a picture, a second paragraph). */
function procedure(blocks: Block[], at: number): Found | null {
  const block = blocks[at];
  if (block.node.type.name !== "orderedList" || block.node.childCount < 2) return null;
  let rich = false;
  block.node.forEach((item) => (rich ||= item.childCount > 1));
  return rich ? { directive: "steps", blocks: [block], title: "This list could be numbered steps", detail: "a step has room for code and pictures, and a reader can tick it off" } : null;
}

function variants(blocks: Block[], at: number): Found | null {
  const found = run(blocks, at, (block) => isCode(block));
  const languages = new Set(found.map((block) => String(block.node.attrs.language ?? "")).filter(Boolean));
  return found.length >= 2 && languages.size >= 2 ? { directive: "tabs", blocks: found, title: "These code blocks could be tabs", detail: `${[...languages].join(", ")} one after another` } : null;
}

function comparison(blocks: Block[], at: number): Found | null {
  const block = blocks[at];
  if (!isParagraph(block) || (block.text.match(CONTRASTS)?.length ?? 0) < 2) return null;
  return { directive: "matrix", blocks: [block], title: "This comparison could be a table", detail: "it sets one thing against another more than once" };
}

/** Headings that ask a question, each with the text under it, two or more in a row at one level. */
function questions(blocks: Block[], at: number): Found | null {
  const asks = (block: Block | undefined) => block?.node.type.name === "heading" && block.text.endsWith("?");
  if (!asks(blocks[at])) return null;
  const level = Number(blocks[at].node.attrs.level);
  let count = 0;
  const found = run(blocks, at, (block) => {
    if (block.node.type.name !== "heading") return true;
    if (Number(block.node.attrs.level) !== level || !block.text.endsWith("?")) return false;
    count += 1;
    return true;
  });
  return count >= 2 ? { directive: "accordion", blocks: found, title: "These questions could fold away", detail: `${count} questions with their answers` } : null;
}

function warning(blocks: Block[], at: number): Found | null {
  const block = blocks[at];
  if (!isParagraph(block) || !WARNING.test(block.text) || block.text.length > SHORT_WARNING) return null;
  return { directive: "callout", blocks: [block], title: "This warning could be a callout", detail: "so a reader skimming does not miss it" };
}

function definition(blocks: Block[], at: number): Found | null {
  const block = blocks[at];
  if (!isParagraph(block) || !DEFINITION.test(block.text) || block.text.length > SHORT_DEFINITION) return null;
  return { directive: "aside", blocks: [block], title: "This definition could be an aside", detail: "out of the main line, still in view" };
}

const RULES = [sequence, procedure, variants, comparison, questions, warning, definition];

/** The offers for `doc`, in reading order, without the dismissed ones; a block is offered at most once. */
export function blockUpgrades(doc: Node, dismissed: ReadonlySet<string> = new Set(), limit = MAX_UPGRADES): Upgrade[] {
  const blocks = topLevel(doc);
  const offers: Upgrade[] = [];
  let at = 0;
  while (at < blocks.length && offers.length < limit) {
    const found = RULES.reduce<Found | null>((first, rule) => first ?? rule(blocks, at), null);
    if (!found) {
      at += 1;
      continue;
    }
    const first = found.blocks[0];
    const key = ignoreIdAt(`upgrade:${found.directive}`, first.text, 0, Math.min(first.text.length, 80));
    if (!dismissed.has(key)) {
      offers.push({ key, directive: found.directive, from: first.from, to: found.blocks[found.blocks.length - 1].to, title: found.title, detail: found.detail });
    }
    at += found.blocks.length;
  }
  return offers;
}

/** What the assistant is asked, which may also answer that the text is better as it is. */
export function upgradeInstruction(directive: Upgrade["directive"]): string {
  const option = MAKE_BLOCK_OPTIONS.find((one) => one.directive === directive);
  const ask = option ? makeBlockInstruction(option) : `Turn the selected text into a :::${directive} block. Keep its meaning and every fact.`;
  return `${ask} If it would not read better that way, answer with the text unchanged.`;
}

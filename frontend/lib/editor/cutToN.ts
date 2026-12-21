/**
 * Cut to N (AGENT-PLAN N7): a budget per section is planned from the draft first, with no model; only then are the
 * paragraphs that carry the cut sent to the model, one block diff each. Numbers, code spans and link targets are the keep
 * list: a rewrite that would drop any is held back and listed, and nothing leaves unless it is accepted.
 */
import type { Node as ProseNode } from "@tiptap/pm/model";
import { factsIn, factsKept } from "./clarity";
import { MAX_REWRITE_BLOCKS } from "./rewriteTargets";
import type { FlaggedBlock } from "./flaggedPass";

const READING_WPM = 230;
/** A paragraph shorter than this has little to give. */
const MIN_PARAGRAPH_WORDS = 25;
/** However hard the target, a paragraph keeps at least this share of its words, or it stops being what it was. */
const MIN_KEPT = 0.4;

export type CutMode = "percent" | "words" | "minutes";

const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** The words the post should end at, or null when `value` is not a number that makes it shorter. */
export function targetWords(mode: CutMode, value: number, currentWords: number): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  const target = mode === "percent" ? Math.round(currentWords * (1 - value / 100)) : mode === "minutes" ? Math.round(value * READING_WPM) : Math.round(value);
  return target >= 1 && target < currentWords ? target : null;
}

export type CutParagraph = { from: number; to: number; words: number; goal: number };
export type CutSection = { heading: string; words: number; facts: number; cut: number; paragraphs: CutParagraph[] };
export type CutPlan = { total: number; target: number; sections: CutSection[]; /** What the plan can reach; less than the ask when the draft has little prose to give. */ reach: number };

/** Prose words of the post, counted as the Checks count them: code is not read. */
export function proseWords(doc: ProseNode): number {
  let words = 0;
  doc.descendants((node) => {
    if (node.type.name === "codeBlock") return false;
    if (node.isText) words += wordsOf(node.text ?? "");
    return true;
  });
  return words;
}

/**
 * The budget per section. Words come out of the paragraphs of every section in proportion to what it has to give, less where
 * it is dense with facts (the numbers, code and links of its keep list), and never past `MIN_KEPT` of a paragraph. Headings,
 * lists, tables and code are not cut.
 */
export function planCut(doc: ProseNode, target: number): CutPlan {
  const sections: CutSection[] = [];
  let headingWords = 0;
  let current: CutSection = { heading: "Opening", words: 0, facts: 0, cut: 0, paragraphs: [] };
  doc.forEach((node, offset) => {
    if (node.type.name === "heading") {
      headingWords += wordsOf(node.textContent);
      if (current.paragraphs.length > 0 || current.words > 0) sections.push(current);
      current = { heading: node.textContent.trim() || "Untitled", words: 0, facts: 0, cut: 0, paragraphs: [] };
      return;
    }
    if (node.type.name === "codeBlock") return;
    const words = wordsOf(node.textContent);
    current.words += words;
    if (node.type.name !== "paragraph") return;
    current.facts += factsIn(node.textContent).length;
    if (words >= MIN_PARAGRAPH_WORDS) current.paragraphs.push({ from: offset + 1, to: offset + node.nodeSize - 1, words, goal: words });
  });
  if (current.paragraphs.length > 0 || current.words > 0) sections.push(current);

  const total = sections.reduce((sum, section) => sum + section.words, 0) + headingWords;
  const wanted = Math.max(0, total - target);
  const room = (section: CutSection) => Math.floor(section.paragraphs.reduce((sum, paragraph) => sum + paragraph.words, 0) * (1 - MIN_KEPT));
  const weight = (section: CutSection) => {
    const give = section.paragraphs.reduce((sum, paragraph) => sum + paragraph.words, 0);
    const density = Math.min(0.6, section.facts / Math.max(1, give / 100) / 10);
    return give * (1 - density);
  };
  // Hand out the cut by weight; a section that hits its limit passes the rest on, so the plan reaches as far as the draft allows.
  let left = wanted;
  for (let round = 0; round < 4 && left > 0; round += 1) {
    const open = sections.filter((section) => section.cut < room(section));
    const sum = open.reduce((acc, section) => acc + weight(section), 0);
    if (sum === 0) break;
    for (const section of open) {
      const share = Math.min(room(section) - section.cut, Math.round((left * weight(section)) / sum));
      section.cut += share;
    }
    left = wanted - sections.reduce((acc, section) => acc + section.cut, 0);
  }
  for (const section of sections) {
    const give = section.paragraphs.reduce((sum, paragraph) => sum + paragraph.words, 0);
    for (const paragraph of section.paragraphs) paragraph.goal = Math.max(Math.ceil(paragraph.words * MIN_KEPT), paragraph.words - Math.round((section.cut * paragraph.words) / Math.max(1, give)));
  }
  const reach = total - sections.reduce((sum, section) => sum + section.cut, 0);
  return { total, target, sections, reach };
}

/** The paragraphs the model is asked about: the ones that carry the most of the cut, up to what one ask can show. */
export function cutBlocks(plan: CutPlan): { blocks: FlaggedBlock[]; goals: Map<string, number>; tooMany: boolean } {
  const all = plan.sections.flatMap((section) => section.paragraphs.filter((paragraph) => paragraph.words - paragraph.goal >= 5));
  const chosen = [...all].sort((a, b) => b.words - b.goal - (a.words - a.goal)).slice(0, MAX_REWRITE_BLOCKS).sort((a, b) => a.from - b.from);
  const goals = new Map<string, number>();
  const blocks = chosen.map<FlaggedBlock>((paragraph, index) => {
    const id = `b${index + 1}`;
    goals.set(id, paragraph.goal);
    return { id, from: paragraph.from, to: paragraph.to, issues: [`cut to about ${paragraph.goal} words (now ${paragraph.words})`] };
  });
  return { blocks, goals, tooMany: all.length > chosen.length };
}

export const cutInstruction = () =>
  'You are cutting a technical blog post to make it shorter without changing what it says. You receive a JSON array of paragraphs, each {"id", "text", "problems": ["cut to about N words (now M)"]}. For each, say the same thing in about that many words: drop padding, repeated points and throat-clearing before dropping anything else. Keep every number, name, link and inline code exactly as written, keep the Markdown and the author\'s voice. Leave a paragraph out of the answer when you cannot shorten it. Answer with ONLY a JSON array of {"id", "text"} for the paragraphs you shortened.';

export type CutProposal = { block: FlaggedBlock; text: string; saved: number; /** Keep-list items the cut would drop. */ drops: string[] };

function jsonArray(answer: string): unknown {
  const start = answer.indexOf("[");
  const end = answer.lastIndexOf("]");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(answer.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** Reads the answer: only a paragraph that really got shorter is a proposal, and each carries what it would drop from the keep list. */
export function parseCutAnswer(answer: string, blocks: FlaggedBlock[], markdownOf: (block: FlaggedBlock) => string): { proposals: CutProposal[]; unreadable: boolean } {
  const list = jsonArray(answer);
  if (!Array.isArray(list)) return { proposals: [], unreadable: true };
  const proposals: CutProposal[] = [];
  const answered = new Set<string>();
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const { id, text } = item as { id?: unknown; text?: unknown };
    const block = blocks.find((candidate) => candidate.id === id);
    if (!block || typeof text !== "string" || answered.has(block.id)) continue;
    answered.add(block.id);
    const original = markdownOf(block);
    const proposed = text.trim();
    const saved = wordsOf(original) - wordsOf(proposed);
    if (!proposed || saved <= 0) continue;
    const kept = factsKept(original, proposed);
    proposals.push({ block, text: proposed, saved, drops: kept.kept ? [] : kept.lost });
  }
  return { proposals, unreadable: false };
}

/**
 * The pass shared by the Clarity pass and the whole-post style pass (AGENT-PLAN §64.3 and §65.2 G2): local
 * rules flag sentences, the paragraphs holding them go to the model in one structured request, and each
 * answer is checked before it is shown as a block diff. No React and no editor here.
 */
import type { Node as ProseNode } from "@tiptap/pm/model";
import { factsKept } from "./clarity";
import { MAX_REWRITE_BLOCKS } from "./rewriteTargets";

/** A problem a rule found, at positions in the document. */
export interface FlaggedSpot {
  from: number;
  to: number;
  message: string;
  /** The sentence a fix rewrites; the span itself when absent. */
  sentence?: { from: number; to: number };
}

/** A paragraph with the problems found in it. `from`–`to` is its inline content, the range a rewrite replaces. */
export interface FlaggedBlock {
  id: string;
  from: number;
  to: number;
  issues: string[];
}

/** The paragraphs holding `spots`, first problems first. Only paragraphs: code, headings and directive blocks are never rewritten by a pass. */
export function flaggedBlocks(doc: ProseNode, spots: FlaggedSpot[]): { blocks: FlaggedBlock[]; tooMany: boolean } {
  const byStart = new Map<number, FlaggedBlock>();
  for (const spot of [...spots].sort((a, b) => a.from - b.from)) {
    const position = Math.min(Math.max(spot.sentence?.from ?? spot.from, 0), doc.content.size);
    const $pos = doc.resolve(position);
    if ($pos.parent.type.name !== "paragraph") continue;
    const from = $pos.start();
    const block = byStart.get(from) ?? { id: `b${byStart.size + 1}`, from, to: from + $pos.parent.content.size, issues: [] };
    if (!block.issues.includes(spot.message)) block.issues.push(spot.message);
    byStart.set(from, block);
  }
  const blocks = [...byStart.values()];
  return { blocks: blocks.slice(0, MAX_REWRITE_BLOCKS), tooMany: blocks.length > MAX_REWRITE_BLOCKS };
}

/** What the model is told to do with each paragraph. */
export function passInstruction(purpose: string): string {
  return `${purpose} You receive a JSON array of paragraphs, each {"id", "text", "problems": [...]}. For each paragraph, fix only what its problems say. Keep every fact, number, name, link and inline code exactly as written, keep the Markdown, and keep the author's voice. Leave a paragraph out of the answer when you would not change it. Answer with ONLY a JSON array of {"id", "text"} for the paragraphs you changed.`;
}

/** The request body: each paragraph's Markdown beside the problems found in it. */
export function passMaterial(blocks: FlaggedBlock[], markdownOf: (block: FlaggedBlock) => string): string {
  return JSON.stringify(blocks.map((block) => ({ id: block.id, text: markdownOf(block), problems: block.issues })));
}

export interface PassProposal {
  block: FlaggedBlock;
  text: string;
}

export interface PassRejection {
  block: FlaggedBlock;
  reason: string;
}

/** A rewrite more than this many times the length of the paragraph is not a fix. */
const MAX_GROWTH = 2.5;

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

/**
 * Reads the model's answer against what was sent. A paragraph it did not return, returned unchanged, or
 * returned for an id that was never asked is skipped; one that lost a fact or grew out of proportion is
 * rejected with the reason, so the card can say so.
 */
export function parsePassAnswer(answer: string, blocks: FlaggedBlock[], markdownOf: (block: FlaggedBlock) => string): { proposals: PassProposal[]; rejections: PassRejection[]; unreadable: boolean } {
  const list = jsonArray(answer);
  if (!Array.isArray(list)) return { proposals: [], rejections: [], unreadable: true };
  const proposals: PassProposal[] = [];
  const rejections: PassRejection[] = [];
  const answered = new Set<string>();
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const { id, text } = item as { id?: unknown; text?: unknown };
    const block = blocks.find((candidate) => candidate.id === id);
    if (!block || typeof text !== "string" || answered.has(block.id)) continue;
    answered.add(block.id);
    const original = markdownOf(block);
    const proposed = text.trim();
    if (!proposed || proposed === original.trim()) continue;
    const check = factsKept(original, proposed);
    if (!check.kept) rejections.push({ block, reason: `dropped ${check.lost.map((fact) => `“${fact}”`).join(", ")}` });
    else if (proposed.length > original.length * MAX_GROWTH) rejections.push({ block, reason: "grew far longer than the paragraph" });
    else proposals.push({ block, text: proposed });
  }
  return { proposals, rejections, unreadable: false };
}

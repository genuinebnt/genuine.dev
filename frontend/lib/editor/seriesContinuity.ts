/**
 * Series continuity (AGENT-PLAN N8), the parts that need no model: a paragraph that repeats one of another part, a term
 * spelled two ways across parts, and a term this part uses that a later part is the one to define. Each result names the
 * other part and where; none of them changes a text by itself.
 */
import type { Node as ProseNode } from "@tiptap/pm/model";
import { plainLine } from "../agent/chatText";
import { definitionPatterns } from "./assumedTerms";

export type PartText = { slug: string; title: string; part: number; markdown: string };

const SHINGLE = 5;
const MIN_WORDS = 25;
/** Share of five-word runs two paragraphs have in common before one is said to repeat the other. */
const REPEAT_SHARE = 0.6;

const wordList = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}' -]/gu, " ").split(/\s+/).filter(Boolean);
const shingles = (words: string[]) => new Set(words.slice(0, Math.max(0, words.length - SHINGLE + 1)).map((_, i) => words.slice(i, i + SHINGLE).join(" ")));

/** A paragraph of the draft, and the same-ness of the closest paragraph of another part. */
export type Repeat = { from: number; to: number; blockPos: number; block: number; otherSlug: string; otherTitle: string; otherPart: number; share: number; quote: string; /** The two paragraphs, whole and without their Markdown marks. */ here: string; there: string };

/** Paragraphs of the draft that another part says nearly the same way: the share of their five-word runs in common. */
export function repeatsOf(doc: ProseNode, parts: PartText[]): Repeat[] {
  const others = parts.flatMap((part) => part.markdown.split(/\n{2,}/).map((paragraph) => ({ part, text: paragraph.trim(), runs: shingles(wordList(paragraph.replace(/[`*_>#]/g, ""))), count: wordList(paragraph).length })).filter((paragraph) => paragraph.count >= MIN_WORDS));
  const found: Repeat[] = [];
  let block = 0;
  doc.forEach((node, offset) => {
    block += 1;
    if (node.type.name !== "paragraph") return;
    const words = wordList(node.textContent);
    if (words.length < MIN_WORDS) return;
    const mine = shingles(words);
    let best: { share: number; part: PartText; text: string } | null = null;
    for (const other of others) {
      let shared = 0;
      for (const run of mine) if (other.runs.has(run)) shared += 1;
      const share = shared / Math.max(1, Math.min(mine.size, other.runs.size));
      if (share >= REPEAT_SHARE && (!best || share > best.share)) best = { share, part: other.part, text: other.text };
    }
    if (best) found.push({ from: offset + 1, to: offset + node.nodeSize - 1, blockPos: offset, block, otherSlug: best.part.slug, otherTitle: best.part.title, otherPart: best.part.part, share: Math.round(best.share * 100), quote: node.textContent.slice(0, 60), here: node.textContent, there: plainLine(best.text, Infinity) });
  });
  return found.slice(0, 3);
}

export type Spelling = { here: string; there: string; otherSlug: string; otherPart: number; from: number; to: number; blockPos: number };

/** `lock-free` here and `lock free` there: compounds whose hyphen, space or joining differs between this part and another. */
export function spellingsOf(doc: ProseNode, parts: PartText[]): Spelling[] {
  const found: Spelling[] = [];
  const reported = new Set<string>();
  doc.forEach((node, offset) => {
    if (node.type.name === "codeBlock") return;
    const text = node.textContent;
    for (const match of text.matchAll(/(?<![\p{L}\p{N}-])([\p{L}]{3,})-([\p{L}]{3,})(?![\p{L}\p{N}-])/gu)) {
      const [here, a, b] = match;
      const key = here.toLowerCase();
      if (reported.has(key)) continue;
      const spaced = new RegExp(`(?<![\\p{L}\\p{N}-])${a} ${b}(?![\\p{L}\\p{N}-])`, "iu");
      const joined = new RegExp(`(?<![\\p{L}\\p{N}-])${a}${b}(?![\\p{L}\\p{N}-])`, "iu");
      let other: PartText | undefined;
      let there = "";
      for (const part of parts) {
        const hit = spaced.exec(part.markdown) ?? joined.exec(part.markdown);
        if (hit) {
          other = part;
          there = hit[0];
          break;
        }
      }
      if (!other) continue;
      reported.add(key);
      const from = offset + 1 + (match.index ?? 0);
      found.push({ here, there, otherSlug: other.slug, otherPart: other.part, from, to: from + here.length, blockPos: offset });
    }
  });
  return found.slice(0, 3);
}

export type EarlyTerm = { term: string; otherSlug: string; otherTitle: string; otherPart: number; from: number; to: number; text: string; blockPos: number; block: number };

/** A term this part uses with no explanation of its own, which a LATER part is the one to introduce. */
export function earlyTerms(doc: ProseNode, terms: string[], parts: PartText[], thisPart: number): EarlyTerm[] {
  const found: EarlyTerm[] = [];
  const later = parts.filter((part) => part.part > thisPart);
  const docText = doc.textBetween(0, doc.content.size, "\n");
  for (const term of terms) {
    if (definitionPatterns(term).some((pattern) => pattern.test(docText))) continue;
    const definer = later.find((part) => definitionPatterns(term).some((pattern) => pattern.test(part.markdown)));
    if (!definer) continue;
    const find = new RegExp(`(?<![\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu");
    let block = 0;
    let done = false;
    doc.forEach((node, offset) => {
      block += 1;
      if (done || node.type.name === "codeBlock" || node.type.name === "heading") return;
      const match = find.exec(node.textContent);
      if (!match) return;
      done = true;
      const from = offset + 1 + match.index;
      found.push({ term, otherSlug: definer.slug, otherTitle: definer.title, otherPart: definer.part, from, to: from + match[0].length, text: match[0], blockPos: offset, block });
    });
  }
  return found.slice(0, 3);
}

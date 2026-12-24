import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import type { Linkable } from "./linkSuggestions";

/**
 * A term the post may lean on: from the glossary (with the author's own definition), the lead words of another post's title, or
 * the post's own words (`ownTerms`), which carry the ways they are explained there.
 */
export type TermSource = { term: string; definition?: string; page?: Linkable; explainedBy?: RegExp[]; /** Only in these capitals: `CAS` is not the word "cas". */ exact?: boolean };

/** What the scan found about one term. `before`: defined, but after the first use. `never`: used more than once and never explained. */
export type TermNote = {
  kind: "before" | "never";
  term: string;
  uses: number;
  /** The first use: the stretch of text, and the top-level block it is in. */
  from: number;
  to: number;
  text: string;
  block: number;
  blockPos: number;
  blockEnd: number;
  /** Where the explanation is, for `before`. */
  definedBlock: number | null;
  definedPos: number | null;
  definition?: string;
  page?: Linkable;
};

/** A term used this often with no explanation is worth a note; once could be a passing word. */
const NEVER_MIN_USES = 2;
const MAX_NOTES = 5;
const MIN_TERM_CHARS = 3;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `Hazard pointers, drawn` names the term `hazard pointers`; a long title names no single term. */
export function termOfTitle(title: string): string | null {
  const lead = title.split(/[,:–—]| - /)[0].trim();
  const words = lead.split(/\s+/).filter(Boolean);
  return lead.length >= MIN_TERM_CHARS + 3 && words.length <= 4 ? lead : null;
}

/** The glossary's entries and the lead of every page's title, each as something a reader could be expected to know already. */
export function termSources(glossary: { term: string; definition: string }[], pages: Linkable[], ownSlug: string): TermSource[] {
  const fromGlossary = glossary.filter((entry) => entry.term.trim().length >= MIN_TERM_CHARS).map((entry) => ({ term: entry.term.trim(), definition: entry.definition.trim() }));
  const known = new Set(fromGlossary.map((source) => source.term.toLowerCase()));
  const fromPages = pages.flatMap((page) => {
    const term = page.slug === ownSlug ? null : termOfTitle(page.title);
    return term && !known.has(term.toLowerCase()) ? [{ term, page }] : [];
  });
  return [...fromGlossary, ...fromPages];
}

export function definitionPatterns(term: string): RegExp[] {
  const t = `${escape(term)}(?:s|es)?`;
  const edge = "(?<![\\p{L}\\p{N}])";
  return [
    new RegExp(`${edge}${t}(?![\\p{L}\\p{N}])\\s*(?:\\([^)]*\\)\\s*)?(?:is|are)\\s+(?:a|an|the|any|when|what|called|how)\\b`, "iu"),
    new RegExp(`${edge}${t}(?![\\p{L}\\p{N}])\\s+(?:means|refers to|stands for|denotes|describes)\\b`, "iu"),
    new RegExp(`\\b(?:called|known as|termed|dubbed|so-called)\\s+["“'‘]?${t}(?![\\p{L}\\p{N}])`, "iu"),
    new RegExp(`${edge}${t}(?![\\p{L}\\p{N}])\\s*\\((?:short for|i\\.e\\.|or |meaning )`, "iu"),
  ];
}

type Use = { block: number; blockPos: number; blockEnd: number; from: number; to: number; text: string; defines: boolean; linked: boolean };

/**
 * Terms the draft leans on without explaining: found by whole-word match in plain prose (code, headings and links are not
 * uses), an explanation being bold text, "X is a …", "X means …", "called X", or a heading that is the term. A term the post links
 * to is taken as explained there. Nothing is guessed; each note carries what its fix would use.
 */
export function termNotes(doc: Node, sources: TermSource[]): TermNote[] {
  const notes: TermNote[] = [];
  const candidates = sources
    .filter((source) => source.term.length >= MIN_TERM_CHARS)
    .map((source) => ({ source, find: new RegExp(`(?<![\\p{L}\\p{N}])${escape(source.term)}(?:s|es)?(?![\\p{L}\\p{N}])`, source.exact ? "gu" : "giu"), defines: [...definitionPatterns(source.term), ...(source.explainedBy ?? [])] }));
  if (candidates.length === 0) return notes;
  const uses = new Map<string, Use[]>();
  const headingDefines = new Map<string, number>();

  let block = 0;
  doc.forEach((top, offset) => {
    block += 1;
    const blockEnd = offset + top.nodeSize;
    if (top.type.name === "codeBlock") return;
    if (top.type.name === "heading") {
      const text = top.textContent.trim().toLowerCase();
      for (const { source } of candidates) if (text === source.term.toLowerCase() && !headingDefines.has(source.term)) headingDefines.set(source.term, block);
      return;
    }
    const blockText = top.textContent;
    top.descendants((node, pos) => {
      if (node.type.name === "codeBlock") return false;
      if (!node.isText) return true;
      const code = node.marks.some((mark) => mark.type.name === "code");
      if (code) return true;
      const linked = node.marks.some((mark) => ["link", "wikilink"].includes(mark.type.name));
      const bold = node.marks.some((mark) => ["bold", "strong"].includes(mark.type.name));
      const text = node.text ?? "";
      for (const { source, find, defines } of candidates) {
        find.lastIndex = 0;
        for (let match = find.exec(text); match; match = find.exec(text)) {
          const from = offset + 1 + pos + match.index;
          const list = uses.get(source.term) ?? [];
          list.push({ block, blockPos: offset, blockEnd, from, to: from + match[0].length, text: match[0], defines: bold || defines.some((pattern) => pattern.test(blockText)), linked });
          uses.set(source.term, list);
        }
      }
      return true;
    });
  });

  for (const { source } of candidates) {
    const found = uses.get(source.term);
    if (!found?.length) continue;
    if (found.some((use) => use.linked)) continue;
    const first = found[0];
    const defining = found.find((use) => use.defines);
    const definedBlock = defining ? defining.block : (headingDefines.get(source.term) ?? null);
    const base = { term: source.term, uses: found.length, from: first.from, to: first.to, text: first.text, block: first.block, blockPos: first.blockPos, blockEnd: first.blockEnd, definition: source.definition, page: source.page };
    if (definedBlock === null) {
      if (found.length >= NEVER_MIN_USES) notes.push({ ...base, kind: "never", definedBlock: null, definedPos: null });
    } else if (definedBlock > first.block) {
      notes.push({ ...base, kind: "before", definedBlock, definedPos: defining ? defining.blockPos : null });
    }
  }
  return notes.sort((a, b) => a.from - b.from).slice(0, MAX_NOTES);
}

/** Short forms a reader of a technical blog knows, or meets daily. */
const EVERYDAY = new Set("AI API APIS ASCII AWS CI CD CLI CPU CPUS CSS CSV CTO DB DNS EU FAQ GB GHZ GIT GPU HTML HTTP HTTPS ID IDE IDS IO IP IT JS JSON JWT KB LLM MB MHZ MIT ML NASA OK OS PC PDF PNG PR PRS QA RAM REST ROM SDK SQL SSD SSH SVG TB TCP TLS TODO TS TV UI UK URL URLS US USA USB UTC UTF UX UUID VM VMS VPS WIP XML YAML".split(" "));
const SHORT_FORM = /(?<![\p{L}\p{N}_-])[A-Z][A-Z0-9]{1,5}(?![\p{L}\p{N}_-])/gu;

/** `write-ahead log (WAL)`, `WAL (write-ahead log)` or `WAL, short for`: a short form with its words beside it. */
const spelledOut = (term: string): RegExp[] => [new RegExp(`\\p{L}\\s*\\(${term}s?\\)`, "u"), new RegExp(`(?<![\\p{L}\\p{N}])${term}s?\\s*(?:\\(\\p{L}+[ -]\\p{L}|,? (?:short for|or (?:the |a |an )?\\p{Ll}+[ -]\\p{L}))`, "u")];

/**
 * Terms neither the glossary nor a title knows: the ones this draft explains itself (a bold phrase and its definition), which
 * may come too late, and short forms such as `MVCC`, which may never be spelled out.
 */
export function ownTerms(doc: Node, known: TermSource[]): TermSource[] {
  const names = new Set(known.map((source) => stem(source.term)));
  const found: TermSource[] = definedTerms(doc, known, Infinity).map(({ term }) => ({ term }));
  for (const { term } of found) names.add(stem(term));
  doc.forEach((top) => {
    if (top.type.name === "codeBlock" || top.type.name === "heading") return;
    for (const [term] of top.textContent.matchAll(SHORT_FORM)) {
      if (EVERYDAY.has(term) || names.has(stem(term))) continue;
      names.add(stem(term));
      found.push({ term, exact: true, explainedBy: spelledOut(term) });
    }
  });
  return found;
}

/**
 * Moves the block at `pos` in front of the one at `to`. False, with nothing changed, when it is no longer the one that explains
 * `term` (the draft was edited since the check ran) or does not come later.
 */
export function moveDefinition(tr: Transaction, { term, pos, to }: { term: string; pos: number; to: number }): boolean {
  if (pos <= to || pos >= tr.doc.content.size) return false;
  const at = tr.doc.resolve(pos);
  const block = tr.doc.nodeAt(pos);
  if (at.depth !== 0 || tr.doc.resolve(to).depth !== 0 || !block?.textContent.toLowerCase().includes(term.toLowerCase())) return false;
  tr.delete(pos, pos + block.nodeSize).insert(to, block);
  return true;
}

/** A term the post explains in bold or by naming it, which the glossary does not have yet: the sentence that explains it is the entry. */
export type GlossaryCandidate = { term: string; definition: string; blockPos: number; blockEnd: number; block: number };

const MAX_CANDIDATES = 3;
const MAX_TERM_WORDS = 4;
/** The glossary's own limits (`domain::glossary`), so what is offered can be saved. */
const MAX_TERM_CHARS = 60;
const MAX_DEFINITION_CHARS = 400;

const stem = (term: string) => term.toLowerCase().replace(/s$/, "");

/** The sentence of `text` that the character at `at` is part of. */
function sentenceAt(text: string, at: number): string {
  let start = 0;
  for (const end of text.matchAll(/[.!?](?=\s|$)/g)) {
    if (end.index >= at) return text.slice(start, end.index + 1).trim();
    start = end.index + 1;
  }
  return text.slice(start).trim();
}

/**
 * Glossary suggestions: a short bold phrase the paragraph goes on to explain ("**epoch** is a …", "called **epoch**"). Only
 * bold text counts, so an ordinary "this is a problem" is never taken for a definition.
 */
export function definedTerms(doc: Node, glossary: { term: string }[], most = MAX_CANDIDATES): GlossaryCandidate[] {
  const known = new Set(glossary.map((entry) => stem(entry.term.trim())));
  const found: GlossaryCandidate[] = [];
  let block = 0;
  doc.forEach((top, offset) => {
    block += 1;
    if (top.type.name !== "paragraph") return;
    const text = top.textContent;
    top.forEach((node, at) => {
      if (found.length >= most || !node.isText || !node.marks.some((mark) => ["bold", "strong"].includes(mark.type.name))) return;
      const term = (node.text ?? "").replace(/^[\s"“'‘]+|[\s.,:;"”'’]+$/g, "");
      if (term.length < MIN_TERM_CHARS || term.length > MAX_TERM_CHARS || term.split(/\s+/).length > MAX_TERM_WORDS || known.has(stem(term))) return;
      const sentence = sentenceAt(text, at);
      if (sentence.length > MAX_DEFINITION_CHARS || !definitionPatterns(term).some((pattern) => pattern.test(sentence))) return;
      known.add(stem(term));
      found.push({ term, definition: sentence, blockPos: offset, blockEnd: offset + top.nodeSize, block });
    });
  });
  return found;
}

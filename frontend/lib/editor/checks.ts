/**
 * What stands between the document and publishing it: the Checks tab, the status bar's count
 * and the publish dialog's checklist all come from here.
 *
 * Everything is read from the editor's document and the WASM renderer's output for it, so the
 * checks are the renderer's own view (a wikilink is broken exactly when the site would show it
 * as broken), not a second parser's guess.
 */

import { noteToSelf } from "./pickUp";
import type { Node } from "@tiptap/pm/model";
import type { LinkState } from "../admin/client";
import { plural } from "../plural";
import type { AccessIssue, Rendered } from "./renderWasm";
import { soleImage } from "./blocks";
import { unlinkedMentions, type Linkable } from "./linkSuggestions";
import { claimsInBlock, isUnsourced, unsourcedNote } from "./claims";
import { needsNote, verdictLine, type ClaimVerdict } from "./claimVerdicts";
import { comparisonNote, type Comparison } from "./contradictions";
import { reportDetail, reportTitle, summarise, type CodeOutcome } from "./codeResults";
import { brokenSyntaxIn, ownSiteProblem, schemeProblem, type OwnPage } from "./linkChecks";
import { readingGrade, repeatedWord } from "./readability";
import { proseCodeFindings } from "./proseCode";
import { definedTerms, ownTerms, termNotes, type GlossaryCandidate, type TermNote, type TermSource } from "./assumedTerms";
import { earlyTerms, repeatsOf, spellingsOf, type PartText, type Repeat } from "./seriesContinuity";
import type { StyleKind } from "./styleChecks";
import { STYLE_RULES } from "./styleSettings";
import type { DocDrift } from "./voiceDrift";

export type CheckSeverity = "error" | "warning" | "note";

export type EditableField = "title" | "slug" | "summary" | "topic" | "coverart" | "tags" | "cover" | "coverAlt";

/** Where a check belongs in the review report; the report groups and labels by this. */
export type CheckArea = "basics" | "seo" | "structure" | "links" | "media" | "prose" | "claims" | "directives" | "code";

export type CheckAction =
  | { kind: "writeAlt"; pos: number }
  | { kind: "createPage"; target: string }
  | { kind: "fixHeading"; pos: number; level: number }
  /** Puts the cursor in the block a check is about. */
  | { kind: "goToBlock"; pos: number }
  | { kind: "editField"; field: EditableField }
  /** A renderer diagnostic names a Markdown line; it opens there in the Markdown view. */
  | { kind: "showLine"; line: number }
  /** A stretch of text that names another page: becomes a wikilink to it. `text` guards against the text having moved. */
  | { kind: "linkMention"; from: number; to: number; text: string; slug: string }
  /** Swaps a stretch of text for another, only while it still says what the check saw. */
  | { kind: "replaceText"; from: number; to: number; text: string; with: string }
  /** Puts new Markdown between two top-level blocks, at document position `at`. */
  | { kind: "insertMarkdown"; at: number; markdown: string }
  /** Puts the paragraph at `pos`, which explains `term`, in front of the block at `to`, where the term is first used. */
  | { kind: "moveDefinition"; term: string; pos: number; to: number }
  /** Shows a paragraph of the draft beside the one of another part that says nearly the same. */
  | { kind: "compareRepeat"; repeat: Repeat }
  /** Changes a wording in another part of the series; a live part gets it in its pending changes. */
  | { kind: "rewordPart"; slug: string; part: number; find: string; with: string }
  /** A directive problem with one obvious syntax fix (a misspelt name, a fence that never closes). */
  | { kind: "mendDirective"; line: number }
  /** A directive problem the assistant repairs by rewriting the block, checked again by the renderer. */
  | { kind: "repairDirective"; line: number; problem: string }
  /** An audit finding about motion with no reduced-motion path: a CSS rule stops it, when the motion is CSS. */
  | { kind: "reduceMotion"; line: number }
  /** An audit finding about a drawing that can flash or plays on with no way to stop it: its times and repeats are settled by rule. */
  | { kind: "calmMotion"; line: number }
  /** An audit finding about colour literals in a drawing: the cleaner puts them on theme tokens. */
  | { kind: "themeColours"; line: number }
  /** An audit finding about a figure with no text alternative: the assistant writes a caption from the figure's own words. */
  | { kind: "captionFigure"; line: number }
  /**
   * Opens "Define this term": a definition to read and add to the glossary. With `definition`, the draft's own sentence;
   * without, the assistant writes one. `after` is where an aside would go.
   */
  | { kind: "defineTerm"; term: string; after: number; definition?: string }
  /** Opens the Checks tab's Writing style block, where each rule's findings are listed. */
  | { kind: "reviewStyle" }
  /** A paragraph that drifts from the author's voice: the assistant rewrites it toward their usual sentence length and grade. */
  | { kind: "rewriteToVoice"; from: number; to: number; usualLength: number; usualGrade: number };

export type Check = {
  id: string;
  area: CheckArea;
  /** The document position of the block the check is about, when it is about one. */
  pos: number | null;
  severity: CheckSeverity;
  title: string;
  detail: string;
  /** The button's words, e.g. "fix", and what it does. */
  action: { label: string; ai: boolean; run: CheckAction } | null;
  /** Other ways to settle the same note, shown beside the first in the passes strip. */
  more?: { label: string; ai: boolean; run: CheckAction }[];
};

export type CheckInput = {
  doc: Node;
  title: string;
  slug: string;
  summary: string;
  topic: string;
  /** True once the author has chosen a cover animation; otherwise the site picks one. */
  hasCoverAnimation: boolean;
  /** The cover picture's address, if one is set. */
  coverImage: string | null;
  /** The cover picture's alt text. */
  coverAlt?: string;
  tagCount: number;
  kind: string;
  slugTaken: boolean;
  rendered: Rendered | null;
  /** What the server last learned about each outbound link, by URL; absent until it has answered. */
  linkStates?: Record<string, LinkState>;
  /** Other published pages whose titles the text may name without linking. */
  linkable?: Linkable[];
  /** This document's own slug, so it never suggests linking to itself. */
  ownSlug?: string;
  /** The owner's Media setting: an image without alt text is an error, not a warning. */
  altRequired?: boolean;
  /** Every page of the site by its public path, and whether readers can open it; a link to one that cannot be opened is flagged. */
  ownPages?: OwnPage[];
  /** Where the editor runs, so an absolute link to this site is read as one of its own pages. */
  origin?: string;
  /** What checking each claim against its cited page found, by claim id; only the ones that were checked. */
  claimVerdicts?: Record<string, ClaimVerdict>;
  /** What "check against my other posts" found: draft sentences another published post may disagree with. */
  comparisons?: Comparison[];
  /** What the writing-style layer found (AGENT-PLAN §65.2 G5): counts per rule, and the paragraphs that drift from the author's voice. */
  style?: { counts: Partial<Record<StyleKind, number>> | null; drift: DocDrift[] };
  /** What testing each runnable code block found, with where the block is; only blocks tested with the code they hold now. */
  codeResults?: { pos: number; outcome: CodeOutcome }[];
  /** Terms the post may assume its reader knows (glossary entries, other posts' leading words); absent until they have loaded. */
  terms?: TermSource[];
  /** The other parts of the series this post belongs to, with their text, and which part this is. */
  series?: { part: number; parts: PartText[] };
};

export type DocumentStats = {
  words: number;
  readingMinutes: number;
  links: number;
  brokenLinks: number;
  images: number;
  headings: number;
  /** The reading grade of the prose, or null when there is too little of it. */
  grade: number | null;
};

const SUMMARY_LIMIT = 160;
const TITLE_LIMIT = 70;
const LONG_PARAGRAPH_WORDS = 150;
const LONG_SENTENCE_WORDS = 45;
const HEADINGLESS_WORDS = 800;
/** Above this school grade the post is hard going for most readers. */
const HARD_GRADE = 14;
const VAGUE_LINK_TEXT = /^(here|click here|this|link|read more|more)$/i;

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;
const longestSentence = (text: string) => Math.max(0, ...text.split(/(?<=[.!?])\s+/).map(wordsIn));

/** The plain paragraphs of a document, which is what a reading grade is worked out from (code and headings are not prose). */
export function proseGrade(doc: Node): number | null {
  const paragraphs: string[] = [];
  doc.forEach((node) => {
    if (node.type.name === "paragraph") paragraphs.push(node.textContent);
  });
  return readingGrade(paragraphs.join(" "));
}

/** Outbound links the server can check, once each, in document order. */
export function outboundLinks(doc: Node, cap = 40): string[] {
  const found = new Set<string>();
  doc.descendants((node) => {
    for (const mark of node.marks) {
      const href = mark.type.name === "link" ? String(mark.attrs.href ?? "") : "";
      if (/^https?:\/\//i.test(href)) found.add(href);
    }
    return true;
  });
  return [...found].slice(0, cap);
}

/** The check for a link the server found gone, silent or off-limits; null for a healthy or unchecked one. */
export function deadLinkCheck(block: number, href: string, state: LinkState | undefined): Omit<Check, "id" | "area" | "pos"> | null {
  const where = `Block ${block} · ${href}`;
  switch (state) {
    case "broken":
      return { severity: "error", title: "Link is gone", detail: `${where} returns 404 or 410`, action: null };
    case "timeout":
      return { severity: "warning", title: "Link didn't answer", detail: `${where} timed out after 10 s`, action: null };
    case "unreachable":
      return { severity: "warning", title: "Link couldn't be reached", detail: `${where} (no connection)`, action: null };
    case "refused":
      return { severity: "note", title: "Link points at a private address", detail: `${where}. It was not fetched, and readers can't open it either.`, action: null };
    default:
      return null;
  }
}


/** No text and nothing but empty paragraphs: a document that was opened and never written in. */
function isBlank(doc: Node): boolean {
  if (doc.textContent.trim()) return false;
  let onlyEmptyParagraphs = true;
  doc.forEach((node) => {
    if (node.type.name !== "paragraph" || node.content.size > 0) onlyEmptyParagraphs = false;
  });
  return onlyEmptyParagraphs;
}

/** The ids below are the contract: a block check's id ends in the block's position. */
const BLOCK_CHECK = /^(alt|repeat|wall|sentence|insecure|dead|vague|heading|mention|claim|syntax|scheme|own|drift|mismatch|term|series|todo)-(\d+)/;

/** Which part of the report a check belongs to, and which block it is about. */
export function whereOf(id: string): { area: CheckArea; pos: number | null } {
  const block = BLOCK_CHECK.exec(id);
  const pos = block ? Number(block[2]) : null;
  const kind = block?.[1] ?? id;
  if (kind === "alt" || kind.startsWith("access-")) return { area: "media", pos };
  if (kind === "claim") return { area: "claims", pos };
  if (kind === "code-summary") return { area: "code", pos: null };
  if (kind === "mismatch") return { area: "code", pos };
  if (["insecure", "dead", "vague", "mention", "syntax", "scheme", "own"].includes(kind) || kind.startsWith("link-")) return { area: "links", pos };
  if (["heading", "wall", "sentence", "no-headings"].includes(kind)) return { area: "structure", pos };
  if (["repeat", "readability", "todo", "drift", "style", "term", "series"].includes(kind)) return { area: "prose", pos };
  if (kind.startsWith("directive-")) return { area: "directives", pos };
  if (["empty-body", "title", "slug"].includes(kind)) return { area: "basics", pos };
  return { area: "seo", pos };
}

/** Drift notes shown in the report; the Writing style block lists them all. */
const MAX_DRIFT_NOTES = 3;

/**
 * The whole-post style summary (G5): one note that says how many style findings the draft has and by which rules, and one per
 * paragraph that drifts from the author's voice, so the report and the review before publish carry them like any other check.
 */
function addStyleChecks(style: CheckInput["style"], add: (check: Omit<Check, "area" | "pos">) => void): void {
  if (!style?.counts) return;
  const total = Object.values(style.counts).reduce((sum, count) => sum + (count ?? 0), 0);
  if (total > 0) {
    const parts = STYLE_RULES.flatMap((rule) => (style.counts?.[rule.kind] ? [`${rule.label.toLowerCase()} ${style.counts[rule.kind]}`] : []));
    add({ id: "style", severity: "note", title: `Writing style: ${total} to look at`, detail: parts.join(" · "), action: { label: "review", ai: false, run: { kind: "reviewStyle" } } });
  }
  for (const drift of style.drift.slice(0, MAX_DRIFT_NOTES)) {
    add({
      id: `drift-${drift.from}`,
      severity: "note",
      title: "Drifts from your voice",
      detail: `¶ ${drift.paragraph} ${drift.message}`,
      action: { label: "✦ rewrite it", ai: true, run: { kind: "rewriteToVoice", from: drift.from, to: drift.to, usualLength: drift.usualLength, usualGrade: drift.usualGrade } },
    });
  }
}

/** Every paragraph of a top-level block with where it starts: the block itself, or the paragraphs inside a list, quote, callout or table. */
function proseIn(block: Node, pos: number): { text: string; pos: number }[] {
  if (block.type.name === "paragraph") return [{ text: block.textContent, pos }];
  const found: { text: string; pos: number }[] = [];
  block.descendants((node, offset) => {
    if (node.type.name !== "paragraph") return true;
    found.push({ text: node.textContent, pos: pos + 1 + offset });
    return false;
  });
  return found;
}

export function runChecks(input: CheckInput): Check[] {
  const checks: Check[] = [];
  const add = (check: Omit<Check, "area" | "pos">) => {
    const where = whereOf(check.id);
    // A check about a block that has no fix of its own can still take the author to the block.
    const action = check.action ?? (where.pos !== null ? { label: "go to", ai: false, run: { kind: "goToBlock" as const, pos: where.pos } } : null);
    // Two findings can share a name (two colours on one line); every row still needs its own.
    const id = checks.some((other) => other.id === check.id) ? `${check.id}-${checks.length}` : check.id;
    checks.push({ ...check, id, ...where, action });
  };

  if (isBlank(input.doc)) {
    add({ id: "empty-body", severity: "error", title: "Nothing written yet", detail: "The body is empty", action: null });
  }
  if (!input.title.trim()) {
    add({ id: "title", severity: "error", title: "No title", detail: "Readers and search see the title first", action: { label: "add", ai: false, run: { kind: "editField", field: "title" } } });
  }
  if (input.slugTaken) {
    add({ id: "slug", severity: "error", title: "Slug is taken", detail: `/${input.slug} belongs to another page`, action: { label: "change", ai: false, run: { kind: "editField", field: "slug" } } });
  }
  if (!input.summary.trim()) {
    add({ id: "summary", severity: "warning", title: "No summary", detail: "Shown in lists, feeds and search results", action: { label: "✦ write", ai: true, run: { kind: "editField", field: "summary" } } });
  } else if (input.summary.length > SUMMARY_LIMIT) {
    add({ id: "summary", severity: "note", title: "Summary is long", detail: `${input.summary.length} of ${SUMMARY_LIMIT} characters; search cuts the rest`, action: { label: "edit", ai: false, run: { kind: "editField", field: "summary" } } });
  }
  if (input.kind === "post" && !input.topic) {
    add({ id: "topic", severity: "note", title: "No topic", detail: "The post won't appear on a topic page", action: { label: "pick", ai: false, run: { kind: "editField", field: "topic" } } });
  }

  if (input.kind === "post" && !input.coverImage) {
    add({ id: "cover", severity: "note", title: "No cover picture", detail: "Lists and share cards fall back to the topic's art", action: { label: "add", ai: false, run: { kind: "editField", field: "cover" } } });
  }
  if (input.coverImage && !input.coverAlt?.trim()) {
    add({ id: "cover-alt", severity: input.altRequired ? "error" : "warning", title: "Cover has no alt text", detail: "Readers who can't see it are told nothing", action: { label: "add", ai: false, run: { kind: "editField", field: "coverAlt" } } });
  }
  if (input.kind === "post" && input.tagCount === 0) {
    add({ id: "tags", severity: "note", title: "No tags", detail: "Tags are how readers find related posts", action: { label: "add", ai: false, run: { kind: "editField", field: "tags" } } });
  }

  if (input.kind === "post" && !input.hasCoverAnimation) {
    add({ id: "cover-animation", severity: "note", title: "Using an automatic cover", detail: "Pick one that fits this article's idea", action: { label: "choose", ai: false, run: { kind: "editField", field: "coverart" } } });
  }

  if (input.title.length > TITLE_LIMIT) {
    add({ id: "title-long", severity: "note", title: "Title is long", detail: `${input.title.length} of ${TITLE_LIMIT} characters; search results cut the rest`, action: { label: "edit", ai: false, run: { kind: "editField", field: "title" } } });
  }

  let block = 0;
  let previousLevel = 0;
  let headings = 0;
  let claims = 0;
  const todos: { block: number; pos: number; note: string }[] = [];
  input.doc.forEach((node, pos) => {
    block += 1;
    const image = soleImage(node);
    if (image && !String(image.attrs.alt ?? "").trim()) {
      const name = String(image.attrs.src ?? "").split("/").pop() ?? "image";
      add({ id: `alt-${pos}`, severity: input.altRequired ? "error" : "warning", title: "Image has no alt text", detail: `Block ${block} · "${name}"`, action: { label: "✦ write", ai: true, run: { kind: "writeAlt", pos: pos + 1 } } });
    }
    for (const { text, pos: at } of proseIn(node, pos)) {
      const note = noteToSelf(text);
      if (note !== null) todos.push({ block, pos: at, note });
      const repeated = repeatedWord(text);
      if (repeated) {
        add({ id: `repeat-${at}`, severity: "note", title: "Repeated word", detail: `Block ${block} says “${repeated} ${repeated}”; fine if meant`, action: null });
      }
      for (const claim of claimsInBlock(text, input.rendered?.claims ?? [])) {
        if (claims >= MAX_CLAIM_NOTES) break;
        const verdict = input.claimVerdicts?.[claim.id];
        if (isUnsourced(claim)) {
          claims += 1;
          add({ id: `claim-${at}-${claim.id}`, severity: "note", ...unsourcedNote(claim), detail: `Block ${block}: ${unsourcedNote(claim).detail}`, action: null });
        } else if (verdict && needsNote(verdict)) {
          claims += 1;
          const differs = verdict.verdict === "contradicted";
          add({
            id: `claim-${at}-${claim.id}`,
            severity: differs ? "warning" : "note",
            title: differs ? "The cited page says something different" : "The cited page does not say this",
            detail: `Block ${block}: “${claim.text.length > 70 ? `${claim.text.slice(0, 70)}…` : claim.text}” · ${verdictLine(verdict)}`,
            action: null,
          });
        }
        for (const found of input.comparisons ?? []) {
          if (found.claim !== claim.id || claims >= MAX_CLAIM_NOTES) continue;
          claims += 1;
          const note = comparisonNote(found);
          add({ id: `claim-${at}-${claim.id}-vs-${found.post_slug}`, severity: note.severity, title: note.title, detail: `Block ${block}: ${note.detail}`, action: null });
        }
      }
      const syntax = brokenSyntaxIn(text);
      if (syntax) add({ id: `syntax-${at}`, severity: "warning", title: syntax.title, detail: `Block ${block} · ${syntax.detail}`, action: null });
      if (wordsIn(text) > LONG_PARAGRAPH_WORDS) {
        add({ id: `wall-${at}`, severity: "note", title: "Wall of text", detail: `Block ${block} runs ${wordsIn(text)} words; split it or add a subheading`, action: null });
      } else if (longestSentence(text) > LONG_SENTENCE_WORDS) {
        add({ id: `sentence-${at}`, severity: "note", title: "Very long sentence", detail: `Block ${block} has a ${longestSentence(text)}-word sentence`, action: null });
      }
    }
    node.descendants((child) => {
      const link = child.marks.find((mark) => mark.type.name === "link");
      if (!link) return;
      const href = String(link.attrs.href ?? "");
      if (href.startsWith("http://")) {
        add({ id: `insecure-${pos}-${href}`, severity: "warning", title: "Link isn't https", detail: `Block ${block} · ${href}`, action: null });
      }
      const scheme = schemeProblem(href);
      if (scheme) add({ id: `scheme-${pos}-${href}`, severity: "warning", title: scheme.title, detail: `Block ${block} · ${scheme.detail}`, action: null });
      const own = input.ownPages ? ownSiteProblem(href, input.origin ?? "", input.ownPages) : null;
      if (own) add({ id: `own-${pos}-${href}`, severity: own.id === "own-missing" ? "error" : "warning", title: own.title, detail: `Block ${block} · ${own.detail}`, action: null });
      const dead = deadLinkCheck(block, href, input.linkStates?.[href]);
      if (dead) add({ ...dead, id: `dead-${pos}-${href}` });
      if (VAGUE_LINK_TEXT.test((child.text ?? "").trim())) {
        add({ id: `vague-${pos}-${href}`, severity: "note", title: "Link text says nothing", detail: `Block ${block} · "${child.text}" → ${href}; screen readers read links out of context`, action: null });
      }
    });
    if (node.type.name === "heading") {
      headings += 1;
      const level = Number(node.attrs.level);
      // The page title is the H1, so the body's first heading may start at H2.
      const allowed = Math.max(previousLevel, 1) + 1;
      if (level > allowed) {
        add({ id: `heading-${pos}`, severity: "note", title: `H${previousLevel || 1} → H${level}`, detail: `Block ${block} skips a level`, action: { label: "fix", ai: false, run: { kind: "fixHeading", pos, level: allowed } } });
      }
      previousLevel = level;
    }
  });
  if (todos.length > 0) {
    const [first] = todos;
    add({ id: `todo-${first.pos}`, severity: "warning", title: todos.length === 1 ? "A note to self is still in the text" : `${todos.length} notes to self are still in the text`, detail: `Block ${first.block} · ${first.note}`, action: null });
  }

  if (headings === 0 && wordsIn(input.doc.textContent) > HEADINGLESS_WORDS) {
    add({ id: "no-headings", severity: "note", title: "No headings", detail: "A long post reads better with subheadings, and the outline needs them", action: null });
  }

  const grade = proseGrade(input.doc);
  if (grade !== null && grade > HARD_GRADE) {
    add({ id: "readability", severity: "note", title: `Reads at grade ${grade}`, detail: "Shorter sentences and plainer words reach more readers", action: null });
  }

  addStyleChecks(input.style, add);
  const tested = input.codeResults ?? [];
  const summary = summarise(tested.map((result) => result.outcome));
  if (summary.failed + summary.flaky > 0) {
    const first = tested.find((result) => result.outcome.status === "failed" || result.outcome.status === "flaky");
    add({
      id: "code-summary",
      severity: "warning",
      title: reportTitle(summary),
      detail: reportDetail(summary),
      action: first ? { label: "go to", ai: false, run: { kind: "goToBlock", pos: first.pos } } : null,
    });
  }

  const seen = new Set<string>();
  for (const link of input.rendered?.links ?? []) {
    if (link.resolved || seen.has(link.target)) continue;
    seen.add(link.target);
    add({ id: `link-${link.target}`, severity: "warning", title: "Broken wikilink", detail: `⟦${link.target}⟧`, action: { label: "create", ai: false, run: { kind: "createPage", target: link.target } } });
  }
  // A term note already offers to link its page, so the same phrase is not listed twice.
  const notedTerms = input.terms ? termNotes(input.doc, [...input.terms, ...ownTerms(input.doc, input.terms)]) : [];
  const notedPages = new Set(notedTerms.flatMap((note) => (note.page ? [note.page.slug] : [])));
  for (const mention of unlinkedMentions(input.doc, input.linkable ?? [], input.ownSlug ?? "")) {
    if (notedPages.has(mention.slug)) continue;
    add({
      id: `mention-${mention.blockPos}-${mention.slug}`,
      severity: "note",
      title: `“${mention.text}” could link to ${mention.title}`,
      detail: `Block ${mention.block} · ⟦${mention.slug}⟧`,
      action: { label: "link", ai: false, run: { kind: "linkMention", from: mention.from, to: mention.to, text: mention.text, slug: mention.slug } },
    });
  }
  for (const issue of input.rendered?.directives ?? []) {
    const run: CheckAction =
      issue.remedy === "mend"
        ? { kind: "mendDirective", line: issue.line }
        : issue.remedy === "assist"
          ? { kind: "repairDirective", line: issue.line, problem: issue.title }
          : { kind: "showLine", line: issue.line };
    const label = issue.remedy === "mend" ? "fix" : issue.remedy === "assist" ? "✦ repair" : "go to";
    add({
      id: `directive-${issue.line}-${issue.title}`,
      severity: issue.severity === "error" ? "error" : issue.severity === "warn" ? "warning" : "note",
      title: issue.title,
      detail: issue.detail,
      action: { label, ai: issue.remedy === "assist", run },
    });
  }

  for (const issue of input.rendered?.access ?? []) {
    // A top-level image is the document's own alt check above; only the ones inside a block are new here.
    if (issue.rule === "image-alt" && !issue.nested) continue;
    add({
      id: `access-${issue.line}-${issue.rule}`,
      severity: issue.severity === "error" ? "error" : issue.severity === "warn" ? "warning" : "note",
      title: issue.title,
      detail: `Line ${issue.line} · ${issue.detail}`,
      action: accessAction(issue),
    });
  }

  for (const finding of proseCodeFindings(input.doc)) {
    add({
      id: `mismatch-${finding.pos}-${finding.kind}`,
      severity: finding.kind === "number" ? "note" : "warning",
      title: finding.title,
      detail: finding.detail,
      action: finding.replace ? { label: `use ${finding.replace.with}`, ai: false, run: { kind: "replaceText", ...finding.replace } } : null,
    });
  }

  for (const note of notedTerms) addTermCheck(add, note);
  if (input.terms) {
    for (const candidate of definedTerms(input.doc, input.terms.filter((source) => source.definition))) addGlossaryCheck(add, candidate);
  }

  if (input.series && input.series.parts.length > 0) addSeriesChecks(add, input.doc, input.series, (input.terms ?? []).map((source) => source.term));

  const rank: Record<CheckSeverity, number> = { error: 0, warning: 1, note: 2 };
  return checks.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/** What an audit finding offers: a fix where one rule or one caption settles it, otherwise the line. */
function accessAction(issue: AccessIssue): Check["action"] {
  if (issue.rule === "colour") return { label: "use tokens", ai: false, run: { kind: "themeColours", line: issue.line } };
  if (issue.rule === "figure-text") return { label: "✦ caption", ai: true, run: { kind: "captionFigure", line: issue.line } };
  if (issue.rule === "motion") return { label: "add still version", ai: false, run: { kind: "reduceMotion", line: issue.line } };
  if (issue.rule === "flashing") return { label: "slow it down", ai: false, run: { kind: "calmMotion", line: issue.line } };
  if (issue.rule === "autoplay") return { label: "end after 5 s", ai: false, run: { kind: "calmMotion", line: issue.line } };
  return { label: "go to", ai: false, run: { kind: "showLine", line: issue.line } };
}

/** Problems that block a confident publish: errors and warnings, not notes. */
export function toFix(checks: Check[]): number {
  return checks.filter((check) => check.severity !== "note").length;
}

const wordsOf = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** The words of prose from `from` to `to`: code is not read word by word. */
export function proseWords(doc: Node, from = 0, to = doc.content.size): number {
  let words = 0;
  doc.nodesBetween(from, to, (node, at) => {
    if (node.type.name === "codeBlock") return false;
    if (node.isText) words += wordsOf((node.text ?? "").slice(Math.max(0, from - at), to - at));
    return true;
  });
  return words;
}

export function documentStats(doc: Node, rendered: Rendered | null): DocumentStats {
  let links = 0;
  let images = 0;
  let headings = 0;
  doc.descendants((node) => {
    if (node.type.name === "image") images += 1;
    if (node.type.name === "heading") headings += 1;
    if (node.type.name === "codeBlock") return false;
    if (node.isText && node.marks.some((mark) => mark.type.name === "link")) links += 1;
    return true;
  });
  const words = proseWords(doc);
  const wikilinks = rendered?.links ?? [];
  return {
    words,
    readingMinutes: rendered?.reading_min ?? Math.max(1, Math.round(words / 230)),
    links: links + wikilinks.length,
    brokenLinks: wikilinks.filter((link) => !link.resolved).length,
    images,
    headings,
    grade: proseGrade(doc),
  };
}

/** Only these stop a publish; every other check is advice the author may publish past. */
const BLOCKING_IDS = new Set(["title", "slug", "empty-body"]);

export const isBlocker = (check: Check) => BLOCKING_IDS.has(check.id);

export type CheckGroups = { blockers: Check[]; warnings: Check[]; notes: Check[] };

/** The checks split the way the publish dialog shows them. */
export function groupChecks(checks: Check[]): CheckGroups {
  return {
    blockers: checks.filter(isBlocker),
    warnings: checks.filter((check) => !isBlocker(check) && check.severity !== "note"),
    notes: checks.filter((check) => !isBlocker(check) && check.severity === "note"),
  };
}

export type PassedCheck = { id: string; title: string; detail: string };

/** What checked out, so a clean publish dialog says why and not just "ready". */
export function passedChecks(
  checks: Check[],
  facts: { title: string; summary: string; tagCount: number; seriesName: string; seriesPart: string; stats: DocumentStats },
): PassedCheck[] {
  const has = (prefix: string) => checks.some((check) => check.id.startsWith(prefix));
  const { stats } = facts;
  const passed: PassedCheck[] = [];
  if (!has("title") && !has("slug") && !has("summary")) {
    passed.push({ id: "basics", title: "Title, summary and slug", detail: `Title is ${facts.title.length} of ${TITLE_LIMIT} characters` });
  }
  if (facts.tagCount > 0 || facts.seriesName) {
    const tags = facts.tagCount > 0 ? plural(facts.tagCount, "tag") : "";
    const series = facts.seriesName ? `part ${facts.seriesPart} of ${facts.seriesName}` : "";
    passed.push({ id: "placement", title: [tags, series].filter(Boolean).join(" · "), detail: "Where readers will find it" });
  }
  if (stats.images > 0 && !has("alt-")) passed.push({ id: "alt", title: "Every image has alt text", detail: plural(stats.images, "image") });
  if (stats.links > 0 && !has("dead-") && !has("link-")) passed.push({ id: "links", title: "No broken links", detail: `${plural(stats.links, "link")} checked` });
  if (stats.headings > 0 && !has("heading-")) passed.push({ id: "headings", title: "Headings in order", detail: plural(stats.headings, "heading") });
  const grade = stats.grade;
  if (grade !== null && !has("readability")) passed.push({ id: "readability", title: `Reads at grade ${grade}`, detail: "Plain enough for most readers" });
  passed.push({ id: "length", title: `${stats.readingMinutes} min read`, detail: `${stats.words.toLocaleString("en-US")} words` });
  return passed;
}

/** More than this is a lecture on sourcing; the report names the first few. */
const MAX_CLAIM_NOTES = 4;

type Button = NonNullable<Check["action"]>;

/** A term the draft explains that the glossary lacks: its sentence, to read and keep as the entry. */
function addGlossaryCheck(add: (check: Omit<Check, "area" | "pos">) => void, found: GlossaryCandidate): void {
  add({
    id: `term-${found.blockPos}-glossary-${found.term}`,
    severity: "note",
    title: `“${found.term}” could go in the glossary`,
    detail: `Block ${found.block} explains it: “${found.definition}”`,
    action: { label: "add to glossary", ai: false, run: { kind: "defineTerm", term: found.term, after: found.blockEnd, definition: found.definition } },
  });
}

/**
 * The ways to settle an assumed-knowledge note: put the paragraph that explains the term where it is first needed, link the author's own post, add the term to the glossary, put its definition
 * in an aside, or say what the post assumes.
 */
function addTermCheck(add: (check: Omit<Check, "area" | "pos">) => void, note: TermNote): void {
  const link: Button | null = note.page ? { label: "link my post", ai: false, run: { kind: "linkMention", from: note.from, to: note.to, text: note.text, slug: note.page.slug } } : null;
  // A term known only from a post's title has no glossary entry yet.
  const entry: Button | null = note.definition ? null : { label: "✦ glossary entry", ai: true, run: { kind: "defineTerm", term: note.term, after: note.blockEnd } };
  const aside: Button | null = note.definition ? { label: "define in an aside", ai: false, run: { kind: "insertMarkdown", at: note.blockEnd, markdown: `:::aside\n**${note.term}.** ${note.definition}\n:::` } } : null;
  const prerequisite: Button | null = note.page
    ? { label: "add a prerequisites line", ai: false, run: { kind: "insertMarkdown", at: 0, markdown: `*Before you start: this post assumes you know ${note.term} (see [[${note.page.slug}]]).*` } }
    : null;
  const up: Button | null = note.definedPos !== null ? { label: "move the definition up", ai: false, run: { kind: "moveDefinition", term: note.term, pos: note.definedPos, to: note.blockPos } } : null;
  const there: Button | null = note.definedPos !== null ? { label: "go to the definition", ai: false, run: { kind: "goToBlock", pos: note.definedPos } } : null;
  const [first, ...rest] = [up, link, entry, aside, prerequisite, there].filter((button): button is Button => button !== null);
  add({
    id: `term-${note.blockPos}-${note.term}`,
    severity: "note",
    title: note.kind === "before" ? `“${note.term}” is used before it is defined` : `“${note.term}” is never defined`,
    detail: note.kind === "before" ? `Block ${note.block} uses it, block ${note.definedBlock} explains it` : `${plural(note.uses, "use")}, first in block ${note.block}; a reader new to it has nowhere to look`,
    action: first ?? { label: "go to", ai: false, run: { kind: "goToBlock", pos: note.blockPos } },
    more: rest,
  });
}

/** Continuity across the series (N8): a repeated passage, a term spelled two ways, a term used before the part that introduces it. */
function addSeriesChecks(add: (check: Omit<Check, "area" | "pos">) => void, doc: Node, series: NonNullable<CheckInput["series"]>, terms: string[]): void {
  for (const repeat of repeatsOf(doc, series.parts)) {
    add({
      id: `series-${repeat.blockPos}-repeat-${repeat.otherSlug}`,
      severity: "note",
      title: `Repeats part ${repeat.otherPart}`,
      detail: `Block ${repeat.block} is ${repeat.share}% the same as a paragraph of “${repeat.otherTitle}”: “${repeat.quote}…”`,
      action: { label: "compare", ai: false, run: { kind: "compareRepeat", repeat } },
    });
  }
  for (const spelling of spellingsOf(doc, series.parts)) {
    add({
      id: `series-${spelling.blockPos}-spelling-${spelling.here}`,
      severity: "note",
      title: `“${spelling.here}” here, “${spelling.there}” in part ${spelling.otherPart}`,
      detail: "One spelling across the series reads as one voice",
      action: { label: `use “${spelling.there}”`, ai: false, run: { kind: "replaceText", from: spelling.from, to: spelling.to, text: spelling.here, with: spelling.there } },
      more: [{ label: `use “${spelling.here}” in part ${spelling.otherPart}`, ai: false, run: { kind: "rewordPart", slug: spelling.otherSlug, part: spelling.otherPart, find: spelling.there, with: spelling.here } }],
    });
  }
  for (const early of earlyTerms(doc, terms, series.parts, series.part)) {
    add({
      id: `series-${early.blockPos}-early-${early.term}`,
      severity: "note",
      title: `“${early.text}” is used before part ${early.otherPart} introduces it`,
      detail: `Block ${early.block} leans on it; “${early.otherTitle}” is where it is explained`,
      action: { label: "go to", ai: false, run: { kind: "goToBlock", pos: early.blockPos } },
    });
  }
}

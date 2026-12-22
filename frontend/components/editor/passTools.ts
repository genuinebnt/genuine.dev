"use client";

import type { Node as ProseNode } from "@tiptap/pm/model";
import { clarityIssues } from "../../lib/editor/clarity";
import { flaggedBlocks, parsePassAnswer, passInstruction, passMaterial, type FlaggedBlock, type FlaggedSpot } from "../../lib/editor/flaggedPass";
import { extractProseWithMap, ignoreKey, mapTextOffsetToPos, sentenceAround, type TextSegment } from "../../lib/editor/grammarMap";
import { ignoreIdAt, readIgnored, styleRuleName } from "../../lib/editor/ignoredIssues";
import { readingGrade } from "../../lib/editor/readability";
import { MAX_REWRITE_BLOCKS } from "../../lib/editor/rewriteTargets";
import { findStyleIssues } from "../../lib/editor/styleChecks";
import { disabledStyleRules } from "../../lib/editor/styleSettings";
import { glossaryTerms } from "../../lib/editor/glossaryTerms";
import { inlineAnswer } from "./aiTasks";
import { createRewrite, trackRange, type Rewrite } from "./extensions/aiSuggestion";
import type { EditorSession } from "./useEditorSession";

type Prose = ReturnType<typeof extractProseWithMap>;

/** The text offsets a rule reported, at document positions. A range inside a placeholder or between blocks maps to nothing and is dropped. */
function atPositions(prose: Prose, from: number, to: number): { from: number; to: number } | null {
  const start = mapTextOffsetToPos(prose.segments as TextSegment[], from);
  const end = mapTextOffsetToPos(prose.segments as TextSegment[], to);
  return start === null || end === null || end <= start ? null : { from: start, to: end };
}

/** The prose a tool works on: the selection when there is one, otherwise the whole post. */
function scopeOf(session: EditorSession): { from: number; to: number } {
  const { editor } = session;
  if (!editor) return { from: 0, to: 0 };
  const { from, to, empty } = editor.state.selection;
  return empty ? { from: 0, to: editor.state.doc.content.size } : { from, to };
}

/** The Markdown of one paragraph, which is what the model reads and what a diff is taken against. */
export function paragraphMarkdown(session: EditorSession, doc: ProseNode, block: FlaggedBlock): string {
  const { editor, renderer } = session;
  if (!editor) return "";
  const paragraph = editor.schema.nodes.paragraph.create(null, doc.slice(block.from, block.to).content);
  return renderer.serialize(editor.schema.topNodeType.create(null, paragraph)).trim();
}

/** The grade the post reads at, before and with `replacements` (paragraph start → its new text). Null when there is too little text. */
function gradeWith(doc: ProseNode, replacements: Map<number, string> = new Map()): number | null {
  const paragraphs: string[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "paragraph") return node.type.name === "doc" || node.type.name === "listItem" || node.type.name === "bulletList" || node.type.name === "orderedList";
    paragraphs.push(replacements.get(pos + 1) ?? node.textContent);
    return false;
  });
  return readingGrade(paragraphs.join(" "));
}

/** What a pass did, as the toast's detail line. */
function summarise(parts: { before: number | null; after: number | null; rejected: number; skipped: number }): string {
  const grade = parts.before !== null && parts.after !== null && parts.before !== parts.after ? `grade ${parts.before} → ${parts.after}` : "";
  return [grade, "facts kept", parts.rejected ? `${parts.rejected} rejected: it lost something` : "", parts.skipped ? `${parts.skipped} changed while it wrote` : ""].filter(Boolean).join(" · ");
}

/**
 * The shared pass: `spotsOf` turns the draft's prose into flagged spots, the paragraphs that hold them go to the
 * model in one structured request, and each answer that keeps every fact becomes a block diff (W1) to accept or reject.
 */
async function runFlaggedPass(
  session: EditorSession,
  pass: { label: string; purpose: string; clean: string; spotsOf: (prose: Prose, scope: { from: number; to: number }, terms: string[]) => FlaggedSpot[] },
): Promise<void> {
  const { editor } = session;
  if (!editor) return;
  const terms = await glossaryTerms();
  const doc = editor.state.doc;
  const prose = extractProseWithMap(doc);
  const { blocks, tooMany } = flaggedBlocks(doc, pass.spotsOf(prose, scopeOf(session), terms));
  if (blocks.length === 0) {
    session.notify({ icon: "✓", tone: "var(--grn)", text: `${pass.label}: nothing to change`, detail: pass.clean });
    return;
  }
  if (tooMany) session.notify({ icon: "✦", tone: "var(--warn)", text: `${pass.label}: the first ${MAX_REWRITE_BLOCKS} paragraphs`, detail: "select fewer to choose which" });
  const markdownOf = (block: FlaggedBlock) => paragraphMarkdown(session, doc, block);
  const held = new Map(blocks.map((block) => [block, trackRange(editor, block)]));
  const answer = await session.ask(passInstruction(pass.purpose), passMaterial(blocks, markdownOf), { before: "", after: "" });
  const { proposals, rejections, unreadable } = parsePassAnswer(answer, blocks, markdownOf);
  const places = new Map(blocks.map((block) => [block, held.get(block)!.now()]));
  for (const range of held.values()) range.release();
  if (unreadable) throw new Error("The model's answer was not a list of paragraphs. Nothing was changed; try again.");

  // A paragraph edited while the model wrote would be diffed against text it never saw.
  const now = editor.state.doc;
  const current = proposals.filter(({ block }) => !places.get(block)!.changed);
  const rewrites: Rewrite[] = [];
  const replacements = new Map<number, string>();
  let unshown = 0;
  for (const { block, text } of current) {
    const content = inlineAnswer(session, text);
    if (typeof content === "string") {
      unshown += 1;
      continue;
    }
    const { from, to } = places.get(block)!;
    const rewrite = createRewrite(now, { from, to, content, kind: pass.label });
    rewrites.push(rewrite);
    replacements.set(from, rewrite.text);
  }
  if (rewrites.length > 0) editor.commands.putRewrites(rewrites);
  session.notify({
    icon: rewrites.length > 0 ? "✦" : "✓",
    tone: rewrites.length > 0 ? "var(--vio)" : "var(--dim)",
    text: rewrites.length > 0 ? `${pass.label} · ${rewrites.length} ${rewrites.length === 1 ? "fix" : "fixes"}` : `${pass.label}: nothing to change`,
    detail: summarise({ before: gradeWith(now), after: gradeWith(now, replacements), rejected: rejections.length + unshown, skipped: proposals.length - current.length }),
  });
}

/** Clarity pass (board "one list of tools"): jargon, undefined initialisms, sentences over 30 words and passive chains. */
export function runClarityPass(session: EditorSession): Promise<void> {
  return runFlaggedPass(session, {
    label: "Clarity pass",
    purpose: "You are clarifying a technical blog post for a newcomer.",
    clean: "no jargon, undefined initialism, long sentence or passive chain",
    spotsOf: (prose, scope, terms) =>
      clarityIssues(prose.text, { placeholders: prose.placeholders, knownTerms: terms }).flatMap((issue) => {
        const range = atPositions(prose, issue.from, issue.to);
        const sentence = atPositions(prose, issue.sentence.from, issue.sentence.to) ?? undefined;
        return range && range.from >= scope.from && range.to <= scope.to ? [{ ...range, message: issue.message, sentence }] : [];
      }),
  });
}

/** The whole-post style pass (AGENT-PLAN §65.2 G2): the style rules that need wording, minus what the author switched off or ignored, sent as one request. */
export function runStylePass(session: EditorSession): Promise<void> {
  return runFlaggedPass(session, {
    label: "Style pass",
    purpose: "You are tightening the prose of a technical blog post.",
    clean: "no flagged sentence is left",
    spotsOf: (prose, scope, terms) => {
      const off = disabledStyleRules();
      const ignored = readIgnored();
      return findStyleIssues(prose.text, { placeholders: prose.placeholders, terms }).flatMap((issue) => {
        if (!issue.needsModel || off.has(issue.kind)) return [];
        if (ignored.has(ignoreIdAt(styleRuleName(issue.kind), prose.text, issue.from, issue.to))) return [];
        const range = atPositions(prose, issue.from, issue.to);
        const sentence = issue.sentence ? (atPositions(prose, issue.sentence.from, issue.sentence.to) ?? undefined) : undefined;
        return range && range.from >= scope.from && range.to <= scope.to ? [{ ...range, message: issue.message, sentence }] : [];
      });
    },
  });
}

/** Consistency (deterministic, the glossary wins): each word written two ways becomes its own small diff, with no model call. */
export async function runConsistency(session: EditorSession): Promise<void> {
  const { editor } = session;
  if (!editor) return;
  const terms = await glossaryTerms();
  const doc = editor.state.doc;
  const prose = extractProseWithMap(doc);
  const scope = scopeOf(session);
  const rewrites: Rewrite[] = [];
  for (const issue of findStyleIssues(prose.text, { placeholders: prose.placeholders, terms })) {
    if (issue.kind !== "consistency" || issue.replacement === undefined) continue;
    const range = atPositions(prose, issue.from, issue.to);
    if (!range || range.from < scope.from || range.to > scope.to) continue;
    const marks = doc.resolve(range.from).marks().map((mark) => mark.toJSON());
    rewrites.push(createRewrite(doc, { ...range, content: [{ type: "text", text: issue.replacement, ...(marks.length ? { marks } : {}) }], kind: "Consistency" }));
  }
  if (rewrites.length === 0) {
    session.notify({ icon: "✓", tone: "var(--grn)", text: "Consistency: nothing to change", detail: "every word is written one way" });
    return;
  }
  editor.commands.putRewrites(rewrites);
  session.notify({ icon: "≈", tone: "var(--vio)", text: `Consistency · ${rewrites.length} ${rewrites.length === 1 ? "spelling" : "spellings"}`, detail: "local, no model · your glossary wins" });
}

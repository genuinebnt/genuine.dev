"use client";

import type { Repeat } from "../../lib/editor/seriesContinuity";
import { rewordPart } from "./otherParts";
import type { JSONContent } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { moveDefinition } from "../../lib/editor/assumedTerms";
import type { CheckAction, EditableField } from "../../lib/editor/checks";
import { placePhraseLinks, type PhraseLink } from "../../lib/editor/linkSuggestions";
import { slugFrom } from "../../lib/editor/metadata";
import { CARD_TITLE_MAX } from "../../lib/socialCard";
import { addReducedMotion, calmMotion, captionFigure, putColoursOnTokens } from "./accessFixes";
import { blockAtLine } from "../../lib/editor/blockLines";
import { ALT_INSTRUCTION } from "../../lib/editor/blockActions";
import { factsKept } from "../../lib/editor/clarity";
import { codeFromAnswer, commentsOnlyWarning } from "../../lib/editor/codeActions";
import { continueInstruction, joined } from "../../lib/editor/continuation";
import { ProposalRefused, answerThatPasses } from "../../lib/editor/proposalChecks";
import { tryToy } from "../../lib/toy/trial";
import { adminCheckProposal } from "../../lib/admin/client";
import { MAX_REWRITE_BLOCKS, rewriteTargets, type RewriteTarget } from "../../lib/editor/rewriteTargets";
import { aiSuggestion, asking, createRewrite, trackRange, type Rewrite } from "./extensions/aiSuggestion";
import { STRIP_TOOLS } from "../../lib/editor/tools";
import type { AiAction } from "./FormatStrip";
import { blocksAround } from "./useComposer";
import { sectionHeadingId } from "../../lib/editor/documentSettings";
import { plural } from "../../lib/plural";
import { showSetting } from "./showSetting";
import type { EditorSession } from "./useEditorSession";

export const unquote = (answer: string) => answer.replace(/^["'“”]+|["'“”]+$/g, "").trim();

/** For an ask whose material is everything the model needs: neither neighbours nor the draft go with it. */
export const NOTHING_AROUND = { before: "", after: "" };

/** A one-sentence summary for lists, feeds and search, from the whole draft. */
export async function draftSummary(session: EditorSession): Promise<string> {
  const answer = await session.ask(
    "Write a one-sentence summary of this document for lists, feeds and search results, at most 160 characters. Answer with the summary only.",
    session.fields.title || session.markdown().slice(0, 400),
  );
  return unquote(answer);
}

/** A short address for the draft, from its title and summary, in the alphabet slugs use. */
export async function draftSlug(session: EditorSession): Promise<string> {
  const answer = await session.ask(
    "Write a URL slug for this document: three to six lowercase words from its title, joined by hyphens, no filler words like 'a' or 'the'. Answer with the slug only.",
    `${session.fields.title}\n${session.fields.summary}`.trim() || session.markdown().slice(0, 400),
  );
  return slugFrom(unquote(answer));
}

/** Links `text` at `from`..`to` to the page `slug`, unless the text has moved since it was found. Returns whether it linked. */
export function linkRange(session: EditorSession, range: { from: number; to: number; text: string; slug: string }): boolean {
  const { editor } = session;
  const wikilink = editor?.schema.marks.wikilink;
  if (!editor || !wikilink || range.to > editor.state.doc.content.size || editor.state.doc.textBetween(range.from, range.to) !== range.text) return false;
  editor.view.dispatch(editor.state.tr.addMark(range.from, range.to, wikilink.create({ target: range.slug })));
  return true;
}

/** Swaps the words of a check for the ones it proposes, as one edit, only while the document still says what the check saw. */
export function replaceRange(session: EditorSession, range: { from: number; to: number; text: string; with: string }): boolean {
  const { editor } = session;
  if (!editor || range.to > editor.state.doc.content.size || editor.state.doc.textBetween(range.from, range.to) !== range.text) return false;
  editor.view.dispatch(editor.state.tr.insertText(range.with, range.from, range.to));
  return true;
}

/** Puts parsed Markdown between two top-level blocks. */
export function insertBlocks(session: EditorSession, at: number, markdown: string): boolean {
  const { editor, renderer } = session;
  if (!editor || at > editor.state.doc.content.size) return false;
  editor.chain().focus().insertContentAt(at, renderer.parse(markdown).content ?? []).run();
  return true;
}

/**
 * Asks which of your published posts a phrase of this draft could link to. The model sees titles and tags only and
 * answers with phrases copied from the draft; `placePhraseLinks` keeps the ones that really are there.
 */
export async function suggestLinks(session: EditorSession, pages: { slug: string; title: string; tags: string[] }[]): Promise<PhraseLink[]> {
  const own = new Set(session.fields.tags.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean));
  const ranked = pages
    .filter((page) => page.slug !== session.initial.slug)
    .map((page) => ({ page, score: page.tags.filter((tag) => own.has(tag.toLowerCase())).length }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 40)
    .map(({ page }) => page);
  if (!session.editor || ranked.length === 0) return [];
  const answer = await session.ask(
    "Below is a list of the author's other posts (slug | title | tags), then the document. Pick up to six places where a phrase of the document could link to one of those posts because the post explains or extends it. Each phrase is 1 to 6 words copied EXACTLY from the document, in plain prose; use each post at most once. Answer with ONLY a JSON array of {\"phrase\": ..., \"slug\": ..., \"why\": one short sentence}, or [] when nothing fits.",
    `Posts:\n${ranked.map((page) => `${page.slug} | ${page.title} | ${page.tags.join(", ")}`).join("\n")}\n\nDocument:\n${session.markdown()}`,
    NOTHING_AROUND,
  );
  return placePhraseLinks(session.editor.state.doc, answer, ranked, session.initial.slug);
}

/** A title for the share card and `og:title`: it may be sharper than the page's title, and fits the card. */
export async function draftShareTitle(session: EditorSession): Promise<string> {
  const answer = await session.ask(
    `Write a title for a link preview of this document: it names what the reader gets, in at most ${CARD_TITLE_MAX} characters, no clickbait and no quotes. Answer with the title only.`,
    `${session.fields.title}\n${session.fields.summary}`.trim() || session.markdown().slice(0, 400),
  );
  return unquote(answer).slice(0, CARD_TITLE_MAX).trim();
}

/** What the model is told about the image at `pos`: its file and the text of the blocks around it (it cannot see the picture). */
export function imageContext(doc: ProseNode, pos: number): string {
  const image = doc.nodeAt(pos);
  if (!image) return "";
  const index = doc.resolve(pos).index(0);
  const nearby = [index - 1, index + 1]
    .filter((i) => i >= 0 && i < doc.childCount)
    .map((i) => doc.child(i).textContent)
    .join("\n");
  return `Image file: ${String(image.attrs.src ?? "")}\nText around it:\n${nearby}`;
}

/** Alt text for the image at `pos`, from its file name and the paragraphs around it. */
export async function draftAlt(session: EditorSession, pos: number): Promise<string> {
  const { editor } = session;
  if (!editor?.state.doc.nodeAt(pos)) return "";
  return unquote(await session.ask(ALT_INSTRUCTION, imageContext(editor.state.doc, pos)));
}

/** Tags for the draft, as bare words, that aren't already on it. */
export async function draftTags(session: EditorSession, known: string[]): Promise<string[]> {
  const answer = await session.ask(
    `Suggest up to three tags for this document, lowercase, one or two words each, comma separated. Prefer these existing tags when they fit: ${known.slice(0, 60).join(", ")}. Answer with the tags only.`,
    session.fields.title,
  );
  const current = new Set(session.fields.tags.split(",").map((tag) => tag.trim().toLowerCase()));
  return answer
    .split(/[,\n]/)
    .map((tag) => tag.replace(/^#/, "").trim().toLowerCase())
    .filter((tag) => tag && !current.has(tag))
    .slice(0, 3);
}

/** Sets the words that go with the image at `pos`: its alt text, or its caption (`title`). */
export function setImageWords(session: EditorSession, pos: number, words: { alt: string } | { title: string | null }) {
  session.editor
    ?.chain()
    .command(({ tr }) => {
      const node = tr.doc.nodeAt(pos);
      if (!node || node.type.name !== "image") return false;
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...words });
      return true;
    })
    .run();
}

/**
 * What a check's button does. The workspace supplies the parts that move the layout (opening a
 * field, the Markdown view at a line); the rest edits the document or the fields here.
 */
export function runCheckAction(
  session: EditorSession,
  action: CheckAction,
  ai: boolean,
  ui: { focusField: (field: EditableField) => void; showLine: (line: number) => void; compareRepeat: (repeat: Repeat) => void },
) {
  switch (action.kind) {
    case "writeAlt":
      draftAlt(session, action.pos)
        .then((alt) => alt && setImageWords(session, action.pos, { alt }))
        .catch(session.aiFailed);
      return;
    case "createPage":
      session
        .createStub(action.target)
        .then(() => session.notify({ icon: "+", tone: "var(--grn)", text: `Created a draft for ⟦${action.target}⟧`, detail: "the link resolves now" }))
        .catch(() => session.notify({ icon: "!", tone: "var(--bad)", text: `Couldn't create ⟦${action.target}⟧` }));
      return;
    case "linkMention":
      linkRange(session, action);
      return;
    case "replaceText":
      replaceRange(session, action);
      return;
    case "compareRepeat":
      ui.compareRepeat(action.repeat);
      return;
    case "rewordPart":
      void rewordPart(session, action);
      return;
    case "defineTerm":
      session.openResult({ kind: "define", term: action.term, after: action.after, definition: action.definition });
      return;
    case "insertMarkdown":
      insertBlocks(session, action.at, action.markdown);
      return;
    case "moveDefinition":
      if (session.editor?.chain().focus().command(({ tr }) => moveDefinition(tr, action)).scrollIntoView().run()) session.notify({ icon: "↑", tone: "var(--grn)", text: `“${action.term}” is now explained before it is used` });
      return;
    case "goToBlock":
      session.editor?.chain().focus().setTextSelection(Math.min(action.pos + 1, session.editor.state.doc.content.size)).scrollIntoView().run();
      return;
    case "fixHeading":
      session.editor
        ?.chain()
        .command(({ tr }) => {
          const node = tr.doc.nodeAt(action.pos);
          if (!node || node.type.name !== "heading") return false;
          tr.setNodeMarkup(action.pos, undefined, { ...node.attrs, level: action.level });
          return true;
        })
        .run();
      return;
    case "editField":
      if (action.field === "summary" && ai) {
        draftSummary(session)
          .then((summary) => summary && session.takeFields({ summary }, { text: "Summary written" }))
          .catch(session.aiFailed);
      }
      ui.focusField(action.field);
      return;
    case "showLine":
      ui.showLine(action.line);
      return;
    case "themeColours":
      if (!putColoursOnTokens(session, action.line)) ui.showLine(action.line);
      return;
    case "reduceMotion":
      if (!addReducedMotion(session, action.line)) ui.showLine(action.line);
      return;
    case "calmMotion":
      if (!calmMotion(session, action.line)) ui.showLine(action.line);
      return;
    case "captionFigure":
      captionFigure(session, action.line)
        .then((done) => !done && ui.showLine(action.line))
        .catch(session.aiFailed);
      return;
    case "mendDirective":
      mendDirectives(session, action.line);
      return;
    case "reviewStyle":
      session.dispatchLayout({ type: "openRight", tab: "checks" });
      showSetting({ id: sectionHeadingId("style"), section: "style" });
      return;
    case "rewriteToVoice":
      void session.composer.run(
        `Rewrite this paragraph in the author's own voice: sentences averaging about ${action.usualLength} words and a reading grade near ${action.usualGrade}. Keep every fact, number, name, code span and link. Answer with the new paragraph only.`,
        { mode: "replace", from: action.from, to: action.to },
      );
      return;
    case "repairDirective":
      if (!repairDirective(session, action.line, action.problem)) ui.showLine(action.line);
      return;
  }
}

/**
 * Applies the directive linter's deterministic fixes (all of them, or the one at `line`) to the draft. The text is
 * replaced as one edit, so ⌘Z undoes the whole pass; what the linter cannot settle is reported, not touched.
 */
export function mendDirectives(session: EditorSession, line?: number) {
  const { renderer, editor, layout } = session;
  const before = session.markdown();
  const mended = renderer.mendDirectives(before, line);
  if (mended.mended === 0 || mended.markdown === before) {
    session.notify({ icon: "✓", tone: "var(--dim)", text: "Nothing to fix by rule", detail: "the rest needs the assistant or you" });
    return;
  }
  if (layout.view === "markdown") session.editMarkdown(mended.markdown);
  else editor?.commands.setContent(session.readBody(mended.markdown));
  session.dispatchSave({ type: "edited" });
  const left = mended.left.length;
  session.notify({
    icon: "✓",
    tone: "var(--grn)",
    text: `Fixed ${plural(mended.mended, "directive")}`,
    detail: left ? `${left} left for the assistant or you · ⌘Z undoes it` : "⌘Z undoes it",
  });
}

/**
 * Asks the assistant to repair the block a directive problem is in: the composer checks every answer with the
 * renderer (three rounds at most) and shows it as a card, so nothing changes until Accept. False when the block
 * cannot be found in the editor, and the caller shows the line instead.
 */
function repairDirective(session: EditorSession, line: number, problem: string): boolean {
  const { editor, renderer } = session;
  if (!editor) return false;
  const block = blockAtLine(editor.state.doc, session.markdown(), line, (node) => renderer.serialize(editor.schema.topNodeType.create(null, node)));
  if (!block) return false;
  void session.composer.run(
    `Repair this block so it renders with no problems. The renderer reports: "${problem}". Fix only its syntax and structure (directive names, arguments, required child blocks, closing fences); keep what it says.`,
    { mode: "replace", ...block },
  );
  return true;
}

/** What a rewrite is called on its card and what the model is told; the four strip actions come from the tool registry. */
export type EditSpec = { kind: string; instruction: string };

/** A sentence for the card when an edit's answer broke the promise its kind makes (comments only), else null. */
function checkFor(kind: string, original: string, answer: string, language: string | null): string | null {
  return kind === "Add comments" ? commentsOnlyWarning(original, answer, language) : null;
}

/** The language of the code block holding `pos`, or null outside one. */
function codeLanguageAt(doc: ProseNode, pos: number): string | null | undefined {
  const parent = doc.resolve(pos).parent;
  return parent.type.name === "codeBlock" ? ((parent.attrs.language as string | null) ?? null) : undefined;
}

/** One of the strip's tools as an edit; undefined for a label the registry does not know. */
export function editSpecFor(action: AiAction): EditSpec | null {
  const instruction = STRIP_TOOLS.find((tool) => tool.label === action)?.instruction;
  return instruction ? { kind: action, instruction } : null;
}

/** What reading and writing text of the draft needs of the session. */
type Draft = Pick<EditorSession, "editor" | "renderer">;

/** The Markdown of a stretch inside one text block: what the model reads, so links, code and emphasis reach it and come back. */
export function rangeMarkdown({ editor, renderer }: Draft, doc: ProseNode, range: RewriteTarget): string {
  if (!editor) return "";
  const paragraph = editor.schema.nodes.paragraph.create(null, doc.slice(range.from, range.to).content);
  return renderer.serialize(editor.schema.topNodeType.create(null, paragraph)).trim();
}

/** The range without the spaces at its ends: a model trims them, so replacing them would join two words. */
export function withoutEdgeSpaces(doc: ProseNode, range: RewriteTarget): RewriteTarget {
  const text = doc.textBetween(range.from, range.to, undefined, "\ufffc");
  return { from: range.from + (text.length - text.trimStart().length), to: range.to - (text.length - text.trimEnd().length) };
}

/** What the card says when an answer dropped a link, code or a number the text had; the author may still want it. */
function lossWarning(original: string, answer: string): string | null {
  const check = factsKept(original, answer);
  return check.kept ? null : `this drops ${check.lost.map((fact) => `“${fact}”`).join(", ")}`;
}

/** The text of the blocks just above and below `pos`, so a one-block ask stays in the draft's voice without sending the draft. */
function neighbours(doc: ProseNode, pos: number): { before: string; after: string } {
  const index = doc.resolve(pos).index(0);
  const text = (i: number) => (i >= 0 && i < doc.childCount ? doc.child(i).textContent.slice(0, NEIGHBOUR_CHARS) : "");
  return { before: text(index - 1), after: text(index + 1) };
}

const NEIGHBOUR_CHARS = 600;
/** Blocks asked about at once; the rate limit and the provider both prefer a few at a time. */
const PARALLEL_BLOCKS = 3;

/**
 * Why a proposal was not shown: the answer is more than text for the block, the renderer's linter found a broken directive in it, or it
 * would have added something that runs or calls another site, or it is code readers can run and it did not pass in the sandbox.
 */
export type Unshown = "structural" | "broken" | "unsafe" | "fails";

const WHY_UNSHOWN: Record<Unshown, string> = {
  structural: "the answer was more than text for this block",
  broken: "it had a broken :::block the linter would not pass",
  unsafe: "it would have added something that runs code or calls another site",
  fails: "readers can run this block, and the new version did not pass in the sandbox",
};

/**
 * The inline content of an answer that can replace text inside one block: a single paragraph (or heading). Anything
 * longer or of another shape would lose words on Accept, so it is reported instead of being cut down.
 */
export function inlineAnswer({ renderer }: Pick<Draft, "renderer">, answer: string): JSONContent[] | Unshown {
  const blocks = renderer.parse(answer).content ?? [];
  const only = blocks.length === 1 ? blocks[0] : null;
  if (!only || (only.type !== "paragraph" && only.type !== "heading")) return blocks.length === 0 ? [{ type: "text", text: answer }] : "structural";
  // Every result passes the directive linter before it is shown (W11).
  if (renderer.render(answer).directives.some((issue) => issue.severity === "error")) return "broken";
  return only.content ?? [];
}

/** The Markdown of the runnable code block holding `range` with `code` in the range's place, and the output fence under it; null for code readers cannot run. */
function runnableBlockWith({ editor, renderer }: Draft, doc: ProseNode, range: RewriteTarget, code: string): string | null {
  const at = doc.resolve(range.from);
  const block = at.parent;
  if (!editor || block.type.name !== "codeBlock" || block.attrs.runnable !== true) return null;
  const text = block.textContent;
  const changed = block.type.create(block.attrs, editor.schema.text(text.slice(0, range.from - at.start()) + code + text.slice(range.to - at.start())));
  const holder = at.node(-1);
  const index = at.index(-1);
  const below = index + 1 < holder.childCount ? holder.child(index + 1) : null;
  const states = below?.type.name === "codeBlock" && /^(output|expected)$/i.test(String(below.attrs.language ?? ""));
  return renderer.serialize(editor.schema.topNodeType.create(null, states && below ? [changed, below] : [changed]));
}

/**
 * Code that replaces part of a block readers can run, held to the same check as a block the assistant writes: it is run in the
 * sandbox and a failure goes back to the model, at most `MAX_CORRECTIONS` times. Null when no version passed.
 */
async function codeThatPasses(session: EditorSession, doc: ProseNode, target: RewriteTarget, first: string, again: (problem: string) => Promise<string>): Promise<string | null> {
  const whole = (code: string) => runnableBlockWith(session, doc, target, code);
  const replaced = whole(doc.textBetween(target.from, target.to));
  const proposed = whole(first);
  if (replaced === null || proposed === null) return first;
  try {
    const { answer } = await answerThatPasses(
      { markdown: proposed, code: first },
      replaced,
      { render: (text) => session.renderer.render(text).html, lint: async () => ({ ok: true }), run: adminCheckProposal, tryToy },
      async ({ problem }) => {
        const code = codeFromAnswer(await again(problem)) ?? "";
        // An answer with no code in it is not a version to run; the check refuses the unchanged text again.
        return code ? { markdown: whole(code) ?? proposed, code } : { markdown: proposed, code: first };
      },
    );
    return answer.code;
  } catch (error) {
    if (error instanceof ProposalRefused) return null;
    throw error;
  }
}

/**
 * One block's proposal: asks about that block and its neighbours only (a small run), reads the answer as inline
 * content and measures its diff. `tweaks` are the author's follow-ups; each asks again from the text now there.
 */
async function proposeRewrite(session: EditorSession, spec: EditSpec, asked: RewriteTarget, tweaks: string[], signal?: AbortSignal): Promise<Rewrite | Unshown | null> {
  const { editor, renderer } = session;
  if (!editor) return null;
  const { doc } = editor.state;
  const language = codeLanguageAt(doc, asked.from);
  const target = language === undefined ? withoutEdgeSpaces(doc, asked) : asked;
  if (target.to <= target.from) return null;
  const original = doc.textBetween(target.from, target.to);
  const material = language === undefined ? rangeMarkdown(session, doc, target) : original;
  const instruction = tweaks.length ? `${spec.instruction} Also: ${tweaks.join("; ")}.` : spec.instruction;
  // Code is text the model returns as code, maybe in a fence; it is never read as Markdown.
  const held = trackRange(editor, target);
  try {
    const answer = await session.ask(instruction, material, neighbours(doc, target.from), signal);
    if (!answer) return null;
    const written = language !== undefined ? codeFromAnswer(answer) : null;
    const code = written && (await codeThatPasses(session, doc, target, written, (problem) => session.ask(`${instruction} Your last version did not pass when it was run: ${problem}`, material, neighbours(doc, target.from), signal)));
    if (written && code === null) return "fails";
    if (code === null && renderer.proposalProblems(answer, material).length > 0) return "unsafe";
    const content = code === null ? inlineAnswer(session, answer) : code ? [{ type: "text", text: code }] : "structural";
    if (typeof content === "string") return content;
    // Words edited while the model wrote would be diffed against text it never saw.
    const { from, to, changed } = held.now();
    if (changed) return null;
    const warning = code === null ? lossWarning(material, answer) : checkFor(spec.kind, original, code, language ?? null);
    return createRewrite(editor.state.doc, { from, to, content, kind: spec.kind, instruction: spec.instruction, tweaks, ...(warning ? { warning } : {}) });
  } finally {
    held.release();
  }
}

/**
 * Asks for an edit of every prose block the selection touches and shows each as its own word-level diff, as it
 * arrives (W1). A selection inside one block is edited as selected. Nothing changes until Accept. When the answer
 * is more than text for a block (the instruction asked for a list or a callout) it is handed to the block composer
 * instead, whose card checks it with the renderer; a result that fails the directive linter is never shown.
 */
export async function requestEdit(session: EditorSession, spec: EditSpec, from: number, to: number): Promise<void> {
  const { editor } = session;
  if (!editor || from >= to) return;
  // Code is edited as selected, inside its one block; prose is rewritten block by block.
  const inCode = codeLanguageAt(editor.state.doc, from) !== undefined && editor.state.doc.resolve(from).sameParent(editor.state.doc.resolve(to));
  const { targets, tooMany } = inCode ? { targets: [{ from, to }], tooMany: false } : rewriteTargets(editor.state.doc, from, to);
  if (targets.length === 0) {
    session.notify({ icon: "✦", tone: "var(--warn)", text: "Nothing to rewrite there", detail: "select some paragraph or heading text" });
    return;
  }
  if (tooMany) session.notify({ icon: "✦", tone: "var(--warn)", text: `Rewriting the first ${MAX_REWRITE_BLOCKS} blocks`, detail: "select fewer to choose which" });
  else if (targets.length > 1) session.notify({ icon: "✦", tone: "var(--vio)", text: `Rewriting ${targets.length} blocks`, detail: "each gets its own diff" });

  let shown = 0;
  let failure: unknown = null;
  let structural = false;
  const unshown: Unshown[] = [];
  const now = await asking(editor, spec.kind, async ({ signal, mark }) => {
    // Held before the first request, so a block still queued when the author types is read where it has moved to.
    const whole = trackRange(editor, { from, to });
    const queue = targets.map(mark);
    const worker = async () => {
      for (let held = queue.shift(); held && !signal.aborted; held = queue.shift()) {
        const target = held.now();
        try {
          const rewrite = target.from < target.to ? await proposeRewrite(session, spec, target, [], signal) : null;
          held.release();
          if (rewrite === "structural") structural = true;
          else if (typeof rewrite === "string") unshown.push(rewrite);
          if (!rewrite || typeof rewrite === "string" || signal.aborted) continue;
          editor.commands.putRewrites([rewrite]);
          // The highlight over the asked text would hide the diff; the caret stays in it, so ⌘↵ takes this one.
          const { selection } = editor.state;
          if (shown === 0 && selection.from === from && selection.to === to) editor.commands.setTextSelection(rewrite.from);
          shown += 1;
        } catch (error) {
          held.release();
          failure ??= error;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL_BLOCKS, targets.length) }, worker));
    const place = whole.now();
    whole.release();
    return place;
  });
  if (!now) return;
  if (failure) throw failure;
  if (shown === 0 && structural && now.from < now.to) {
    void session.composer.run(spec.instruction, { mode: "replace", from: now.from, to: now.to });
    return;
  }
  if (unshown.length > 0) session.notify({ icon: "!", tone: "var(--warn)", text: unshown.length === 1 ? "1 suggestion was not shown" : `${unshown.length} suggestions were not shown`, detail: WHY_UNSHOWN[unshown[0]] });
}

/** One of the strip's four rewrites over a selection. */
export function requestRewrite(session: EditorSession, action: AiAction, from: number, to: number): Promise<void> {
  const spec = editSpecFor(action);
  return spec ? requestEdit(session, spec, from, to) : Promise.resolve();
}

/** Asks for one sentence again without the style problem a check found in it. */
export function fixSentence(session: EditorSession, sentence: { from: number; to: number }, problem: string): Promise<void> {
  const instruction = `Rewrite this sentence to fix a style problem: ${problem}. Keep every fact and any Markdown in it. Answer with the new sentence only.`;
  return requestEdit(session, { kind: "Rewrite", instruction }, sentence.from, sentence.to);
}

/** Asks again for one block with one more instruction from the author ("shorter"), keeping the other blocks' proposals. */
export async function tweakRewrite(session: EditorSession, rewrite: Rewrite, instruction: string): Promise<void> {
  const { editor } = session;
  if (!editor || !rewrite.instruction) return;
  const next = await proposeRewrite(session, { kind: rewrite.kind, instruction: rewrite.instruction }, rewrite, [...rewrite.tweaks, instruction]);
  if (!next) return;
  if (typeof next === "string") {
    session.notify({ icon: "!", tone: "var(--warn)", text: "That tweak was not shown", detail: WHY_UNSHOWN[next] });
    return;
  }
  // Accepted or rejected while the model wrote: the answer must not bring the card back.
  if (!aiSuggestion(editor.state).rewrites.some((one) => one.id === rewrite.id)) return;
  editor.commands.putRewrites([{ ...next, id: rewrite.id }]);
}

const EMPTY_DRAFT_PROMPT = "This draft is empty. Write its opening from its title and tags and put it into the draft. If there is no title to go on, ask me what it is about.";

/**
 * Grey text at the cursor that carries the writing on, taken with Tab. The model sees the words on both sides of the cursor, and the
 * answer goes where the cursor was when it was asked, even if the author has clicked elsewhere since.
 */
export async function continueWriting(session: EditorSession): Promise<void> {
  const { editor, renderer } = session;
  if (!editor) return;
  // An empty draft has no sentence to carry on from, so the assistant writes its opening; the AI tab is where its Allow card shows.
  if (!session.markdown().trim()) {
    session.dispatchLayout({ type: "openRight", tab: "ai" });
    await session.sendChat(EMPTY_DRAFT_PROMPT, "Write the opening");
    return;
  }
  const { doc, selection } = editor.state;
  const { $to: caret, to: pos } = selection;
  if (!caret.parent.isTextblock || caret.parent.type.name === "codeBlock") {
    session.notify({ icon: "✦", tone: "var(--warn)", text: "Continue writing needs the cursor in text", detail: "for a block, type / and describe it" });
    return;
  }
  const start = sideMarkdown(session, doc, { from: caret.start(), to: pos });
  const rest = sideMarkdown(session, doc, { from: pos, to: caret.end() });
  // With "Send only the selected block" on, only the paragraph the cursor is in is sent, unless it is still empty.
  const alone = session.aiSelectionOnly && start.trim() !== "";
  const around = alone ? NOTHING_AROUND : blocksAround(doc, renderer, caret.before(1), caret.before(1));
  const place = { before: joinBlocks(around.before, start), after: joinBlocks(rest, around.after) };
  if (!place.before.trim()) {
    session.notify({ icon: "✦", tone: "var(--warn)", text: "Nothing to continue yet", detail: "write a first sentence, or type / and describe a block" });
    return;
  }
  await asking(editor, "Continue writing", async ({ signal, mark }) => {
    const held = mark({ from: pos, to: pos });
    const answer = await session.ask(continueInstruction(place), "", place, signal);
    if (signal.aborted) return;
    const now = held.now();
    if (now.changed || !editor.state.doc.resolve(now.from).parent.isTextblock) return;
    const text = joined(start, answer, rest);
    const content = text.trim() ? inlineAnswer(session, text.trim()) : [];
    if (typeof content === "string" || content.length === 0) {
      session.notify({ icon: "✦", tone: "var(--dim)", text: "No continuation this time", detail: typeof content === "string" ? "the answer was more than a sentence or two" : "the answer only repeated what is there" });
      return;
    }
    editor.commands.showGhost({ pos: now.from, content: [...space(/^\s*/.exec(text)), ...content, ...space(/\s*$/.exec(text))] });
  });
}

const joinBlocks = (...parts: string[]) => parts.map((part) => part.trim()).filter(Boolean).join("\n\n");

/** One side of the cursor as Markdown, with the spaces at its ends, which decide whether the answer needs one. */
function sideMarkdown(session: EditorSession, doc: ProseNode, range: { from: number; to: number }): string {
  const text = doc.textBetween(range.from, range.to);
  if (!text.trim()) return text;
  return `${/^\s*/.exec(text)?.[0]}${rangeMarkdown(session, doc, range).trim()}${/\s*$/.exec(text)?.[0]}`;
}

/** The spaces the parser would trim from the ends of an answer, as content of their own. */
const space = (found: RegExpExecArray | null): JSONContent[] => (found?.[0] ? [{ type: "text", text: found[0] }] : []);

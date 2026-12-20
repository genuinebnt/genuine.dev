"use client";

import type { Node as ProseNode } from "@tiptap/pm/model";
import type { CheckAction, EditableField } from "../../lib/editor/checks";
import { placePhraseLinks, type PhraseLink } from "../../lib/editor/linkSuggestions";
import { slugFrom } from "../../lib/editor/metadata";
import { CARD_TITLE_MAX } from "../../lib/socialCard";
import { blockAtLine } from "../../lib/editor/blockLines";
import { MAX_REWRITE_BLOCKS, rewriteTargets, type RewriteTarget } from "../../lib/editor/rewriteTargets";
import { createRewrite, type Rewrite } from "./extensions/aiSuggestion";
import { AI_ACTIONS, type AiAction } from "./FormatStrip";
import type { EditorSession } from "./useEditorSession";

/** Field ids the Document tab gives its inputs, so a check or a meta chip can focus one. */
export const fieldId = (field: EditableField) => `ed-f-${field}`;

const unquote = (answer: string) => answer.replace(/^["'“”]+|["'“”]+$/g, "").trim();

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

/** Alt text for the image at `pos`, from its file name and the paragraphs around it. */
export async function draftAlt(session: EditorSession, pos: number): Promise<string> {
  const { editor } = session;
  const image = editor?.state.doc.nodeAt(pos);
  if (!editor || !image) return "";
  const $pos = editor.state.doc.resolve(pos);
  const index = $pos.index(0);
  const doc = editor.state.doc;
  const nearby = [index - 1, index + 1]
    .filter((i) => i >= 0 && i < doc.childCount)
    .map((i) => doc.child(i).textContent)
    .join("\n");
  const answer = await session.ask(
    "Write alt text for this image: one sentence saying what it shows, for someone using a screen reader. Answer with the alt text only.",
    `Image file: ${String(image.attrs.src ?? "")}\nText around it:\n${nearby}`,
  );
  return unquote(answer);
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

export function setImageAlt(session: EditorSession, pos: number, alt: string) {
  session.editor
    ?.chain()
    .command(({ tr }) => {
      const node = tr.doc.nodeAt(pos);
      if (!node || node.type.name !== "image") return false;
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, alt });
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
  ui: { focusField: (field: EditableField) => void; showLine: (line: number) => void },
) {
  switch (action.kind) {
    case "writeAlt":
      draftAlt(session, action.pos)
        .then((alt) => alt && setImageAlt(session, action.pos, alt))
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
          .then((summary) => summary && session.setField("summary", summary))
          .catch(session.aiFailed);
      }
      ui.focusField(action.field);
      return;
    case "showLine":
      ui.showLine(action.line);
      return;
    case "mendDirective":
      mendDirectives(session, action.line);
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
  else editor?.commands.setContent(renderer.parse(mended.markdown));
  session.dispatchSave({ type: "edited" });
  const left = mended.left.length;
  session.notify({
    icon: "✓",
    tone: "var(--grn)",
    text: `Fixed ${mended.mended} directive${mended.mended === 1 ? "" : "s"}`,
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

/** What each of the strip's AI actions asks for. */
const REWRITE_INSTRUCTIONS: Record<AiAction, string> = {
  Rewrite: "Rewrite this text so it reads better, keeping its meaning, its voice and any Markdown in it. Answer with the new text only.",
  Shorten: "Shorten this text, keeping every fact and any Markdown in it. Answer with the new text only.",
  Expand: "Expand this text with a sentence or two more detail, in the same voice, keeping any Markdown in it. Answer with the new text only.",
  "Fix tone": "Fix the tone of this text: plain, direct and friendly, no hype, no filler. Keep any Markdown in it. Answer with the new text only.",
};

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
 * One block's proposal: asks about that block and its neighbours only (a small run), reads the answer as inline
 * content and measures its diff. `tweaks` are the author's follow-ups; each asks again from the text now there.
 */
async function proposeRewrite(session: EditorSession, kind: AiAction, target: RewriteTarget, tweaks: string[]): Promise<Rewrite | null> {
  const { editor } = session;
  if (!editor) return null;
  const { doc } = editor.state;
  const original = doc.textBetween(target.from, target.to);
  const instruction = tweaks.length ? `${REWRITE_INSTRUCTIONS[kind]} Also: ${tweaks.join("; ")}.` : REWRITE_INSTRUCTIONS[kind];
  const answer = await session.ask(instruction, original, neighbours(doc, target.from));
  if (!answer) return null;
  const place = relocated(editor.state.doc, target, original);
  return place ? createRewrite(editor.state.doc, { ...place, content: session.inlineFrom(answer), kind, tweaks }) : null;
}

/**
 * Where `original` is now. Blocks taken or edited while the model wrote shift positions, so a range that no
 * longer reads as it did is looked for as a whole block; if it is gone or ambiguous it is not rewritten.
 */
function relocated(doc: ProseNode, target: RewriteTarget, original: string): RewriteTarget | null {
  if (target.to <= doc.content.size && doc.textBetween(target.from, target.to) === original) return target;
  const matches: RewriteTarget[] = [];
  doc.descendants((node, pos) => {
    if (node.isTextblock && node.textContent === original) matches.push({ from: pos + 1, to: pos + node.nodeSize - 1 });
    return !node.isTextblock;
  });
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Asks for a rewrite of every prose block the selection touches and shows each as its own word-level diff, as
 * it arrives. A selection inside one block is rewritten as selected. Nothing changes until Accept.
 */
export async function requestRewrite(session: EditorSession, action: AiAction, from: number, to: number): Promise<void> {
  const { editor } = session;
  if (!editor || from >= to) return;
  const { targets, tooMany } = rewriteTargets(editor.state.doc, from, to);
  if (targets.length === 0) {
    session.notify({ icon: "✦", tone: "var(--warn)", text: "Nothing to rewrite there", detail: "select some paragraph or heading text" });
    return;
  }
  if (tooMany) session.notify({ icon: "✦", tone: "var(--warn)", text: `Rewriting the first ${MAX_REWRITE_BLOCKS} blocks`, detail: "select fewer to choose which" });
  else if (targets.length > 1) session.notify({ icon: "✦", tone: "var(--vio)", text: `Rewriting ${targets.length} blocks`, detail: "each gets its own diff" });

  let first = true;
  let failure: unknown = null;
  const queue = [...targets];
  const worker = async () => {
    for (let target = queue.shift(); target; target = queue.shift()) {
      try {
        const rewrite = await proposeRewrite(session, action, target, []);
        if (!rewrite) continue;
        if (first) editor.commands.showRewrites([rewrite]);
        else editor.commands.putRewrite(rewrite);
        first = false;
      } catch (error) {
        failure ??= error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL_BLOCKS, targets.length) }, worker));
  if (failure) throw failure;
}

/** Asks again for one block with one more instruction from the author ("shorter"), keeping the other blocks' proposals. */
export async function tweakRewrite(session: EditorSession, rewrite: Rewrite, instruction: string): Promise<void> {
  const { editor } = session;
  if (!editor) return;
  const kind = AI_ACTIONS.find((action) => action === rewrite.kind);
  if (!kind) return;
  const next = await proposeRewrite(session, kind, rewrite, [...rewrite.tweaks, instruction]);
  if (next) editor.commands.putRewrite({ ...next, id: rewrite.id });
}

/** Grey text after the cursor continuing its paragraph, taken with Tab. */
export async function continueWriting(session: EditorSession): Promise<void> {
  const { editor } = session;
  if (!editor) return;
  const { selection } = editor.state;
  const paragraph = selection.$from.parent;
  if (!paragraph.isTextblock || paragraph.type.name === "codeBlock") return;
  const answer = await session.ask(
    "Continue this paragraph with one or two sentences in the same voice. Answer with the new words only; don't repeat what's there.",
    paragraph.textContent,
  );
  const text = answer.trim();
  if (!text || editor.state.selection.to !== selection.to) return;
  editor.commands.showGhost({ pos: selection.to, text: (/\s$/.test(paragraph.textContent) ? "" : " ") + text });
}

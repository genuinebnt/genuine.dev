"use client";

import type { CheckAction, EditableField } from "../../lib/editor/checks";
import { diffWords, wordDelta } from "../../lib/editor/wordDiff";
import type { AiAction } from "./FormatStrip";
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
  }
}

/** What each of the strip's AI actions asks for. */
const REWRITE_INSTRUCTIONS: Record<AiAction, string> = {
  Rewrite: "Rewrite this text so it reads better, keeping its meaning, its voice and any Markdown in it. Answer with the new text only.",
  Shorten: "Shorten this text, keeping every fact and any Markdown in it. Answer with the new text only.",
  Expand: "Expand this text with a sentence or two more detail, in the same voice, keeping any Markdown in it. Answer with the new text only.",
  "Fix tone": "Fix the tone of this text: plain, direct and friendly, no hype, no filler. Keep any Markdown in it. Answer with the new text only.",
};

/**
 * Asks for a rewrite of `from`–`to` and shows it in the text as a word-level diff. The range must
 * sit inside one paragraph: the answer replaces inline text, never whole blocks. `tweaks` are the
 * author's follow-ups ("shorter"); each asks again from the original text, not from the last answer.
 */
export async function requestRewrite(
  session: EditorSession,
  action: AiAction,
  from: number,
  to: number,
  tweaks: string[] = [],
): Promise<void> {
  const { editor } = session;
  if (!editor || from >= to) return;
  const { doc } = editor.state;
  if (!doc.resolve(from).sameParent(doc.resolve(to))) {
    session.notify({ icon: "✦", tone: "var(--warn)", text: "Select text inside one paragraph", detail: "a rewrite replaces words, not blocks" });
    return;
  }
  const original = doc.textBetween(from, to);
  const instruction = tweaks.length ? `${REWRITE_INSTRUCTIONS[action]} Also: ${tweaks.join("; ")}.` : REWRITE_INSTRUCTIONS[action];
  const answer = await session.ask(instruction, original);
  if (!answer) return;
  const content = session.inlineFrom(answer);
  const text = content.map((part) => part.text ?? "").join("");
  const ops = diffWords(original, text);
  const delta = wordDelta(ops);
  editor.commands.showRewrite({
    from,
    to,
    content,
    text,
    ops,
    request: { kind: action, tweaks },
    action: `${action}${tweaks.length ? " · tweaked" : ""} · ${delta <= 0 ? "−" : "+"}${Math.abs(delta)} words`,
  });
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

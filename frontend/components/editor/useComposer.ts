"use client";

import { useCallback, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { adminAiCompose, type AiComposeOut } from "../../lib/admin/client";
import { describeAttempt, verdictOf, type Verdict } from "../../lib/editor/compose";
import type { EditorFields } from "../../lib/editor/formState";
import type { Renderer as MarkdownRenderer } from "../../lib/editor/renderWasm";

/** Where an answer goes. A range with `from === to` inserts; a wider one replaces what it covers. */
export type ComposeTarget = { mode: "insert" | "replace"; from: number; to: number };

type Asked = { target: ComposeTarget; instruction: string; selection: string; before: string; after: string };

export type ComposeState =
  | { phase: "idle" }
  | { phase: "working"; asked: Asked }
  | { phase: "ready"; asked: Asked; result: AiComposeOut; verdict: Verdict; summary: string; stale: boolean; basis: string }
  | { phase: "failed"; asked: Asked; message: string };

/** How many top-level blocks on each side of the caret the model is shown. */
const NEIGHBOURS = 2;

/** The Markdown of the blocks in `from`–`to`, or their text when the slice will not serialise. */
function markdownBetween(doc: Node, renderer: MarkdownRenderer, from: number, to: number): string {
  if (to <= from) return "";
  try {
    return renderer.serialize(doc.cut(from, to)).trim();
  } catch {
    return doc.textBetween(from, to, "\n\n");
  }
}

/** The blocks around `pos`: a few above and a few below, as Markdown. */
export function blocksAround(doc: Node, renderer: MarkdownRenderer, from: number, to: number): { before: string; after: string } {
  const index = (pos: number) => doc.resolve(Math.min(Math.max(pos, 0), doc.content.size)).index(0);
  const offsetOf = (i: number) => {
    let offset = 0;
    for (let n = 0; n < i && n < doc.childCount; n += 1) offset += doc.child(n).nodeSize;
    return offset;
  };
  const first = index(from);
  const last = to > from ? index(to - 1) : first;
  const beforeFrom = offsetOf(Math.max(0, first - NEIGHBOURS));
  const beforeTo = offsetOf(first);
  const afterFrom = offsetOf(Math.min(doc.childCount, last + 1));
  const afterTo = offsetOf(Math.min(doc.childCount, last + 1 + NEIGHBOURS));
  return { before: markdownBetween(doc, renderer, beforeFrom, beforeTo), after: markdownBetween(doc, renderer, afterFrom, afterTo) };
}

/**
 * The block composer: asks the server for a block (or a change to the selection), keeps the answer as
 * a card with the renderer's verdict, and writes it into the draft only when the author accepts.
 * The draft stays the author's until then; if it changed under the answer, accepting says so.
 */
export function useComposer(deps: {
  editor: Editor | null;
  renderer: MarkdownRenderer;
  fields: () => EditorFields;
  markdown: () => string;
  notify: (toast: { icon: string; tone: string; text: string; detail?: string }) => void;
  aiFailed: (error: unknown) => void;
}) {
  const { editor, renderer, fields, markdown, notify, aiFailed } = deps;
  const [state, setState] = useState<ComposeState>({ phase: "idle" });
  /** Only the newest request may land; an older answer arriving late is dropped. */
  const latest = useRef(0);

  const run = useCallback(
    async (instruction: string, target: ComposeTarget) => {
      if (!editor || !instruction.trim()) return;
      const doc = editor.state.doc;
      const { before, after } = blocksAround(doc, renderer, target.from, target.to);
      const selection = target.mode === "replace" ? markdownBetween(doc, renderer, ...blockSpan(doc, target)) || doc.textBetween(target.from, target.to, "\n") : "";
      const asked: Asked = { target, instruction: instruction.trim(), selection, before, after };
      const ticket = ++latest.current;
      setState({ phase: "working", asked });
      const current = fields();
      try {
        const result = await adminAiCompose({
          instruction: asked.instruction,
          selection,
          before,
          after,
          document: markdown(),
          meta: {
            title: current.title,
            summary: current.summary,
            tags: current.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
            kind: current.kind,
            series: current.seriesName,
          },
        });
        if (ticket !== latest.current) return;
        setState({
          phase: "ready",
          asked,
          result,
          verdict: verdictOf(result.diagnostics),
          summary: describeAttempt(result.directives, result.attempts),
          stale: false,
          basis: basisOf(editor.state.doc, target),
        });
      } catch (error) {
        if (ticket !== latest.current) return;
        setState({ phase: "failed", asked, message: error instanceof Error ? error.message : "The request failed" });
        aiFailed(error);
      }
    },
    [editor, renderer, fields, markdown, aiFailed],
  );

  const discard = useCallback(() => {
    latest.current += 1;
    setState({ phase: "idle" });
  }, []);

  /** Asks again, with `extra` ("shorter") added to the first instruction when the author tweaks. */
  const retry = useCallback(
    (extra?: string) => {
      if (state.phase === "idle") return;
      const { asked } = state;
      void run(extra?.trim() ? `${asked.instruction}. Also: ${extra.trim()}` : asked.instruction, asked.target);
    },
    [state, run],
  );

  const accept = useCallback((where: "here" | "below" = "here") => {
    if (!editor || state.phase !== "ready") return;
    // The answer was written against the draft as it was. If the text before the target or the
    // selected text itself has changed, the position no longer means what it did.
    if (basisOf(editor.state.doc, state.asked.target) !== state.basis) {
      setState({ ...state, stale: true });
      return;
    }
    const { target } = state.asked;
    const markdownAnswer = state.result.markdown;
    const content = renderer.parse(markdownAnswer).content ?? [];
    const doc = editor.state.doc;
    const range = { from: target.from, to: target.to };
    if (target.mode === "replace" && where === "below") {
      // Keep the selected text and put the answer after its block instead.
      const end = blockSpan(doc, target)[1];
      range.from = end;
      range.to = end;
    } else if (target.mode === "replace") {
      const inOneBlock = doc.resolve(target.from).depth >= 1 && doc.resolve(target.from).sameParent(doc.resolve(target.to));
      const onlyAParagraph = content.length === 1 && content[0].type === "paragraph";
      if (inOneBlock && onlyAParagraph) {
        editor.chain().focus().insertContentAt(range, content[0].content ?? []).run();
        setState({ phase: "idle" });
        return;
      }
      [range.from, range.to] = blockSpan(doc, target);
    }
    editor.chain().focus().insertContentAt(range, content).run();
    setState({ phase: "idle" });
    notify({ icon: "✦", tone: "var(--vio)", text: target.mode === "replace" && where === "here" ? "Selection replaced" : "Block inserted", detail: "⌘Z undoes it" });
  }, [editor, renderer, state, notify]);

  return { state, run, retry, accept, discard };
}

/** The top-level blocks a replacement covers, when the answer is more than inline text. */
function blockSpan(doc: Node, target: ComposeTarget): [number, number] {
  const $from = doc.resolve(target.from);
  const $to = doc.resolve(target.to);
  if ($from.depth < 1 || $to.depth < 1) return [target.from, target.to];
  return [$from.before(1), $to.after(1)];
}

/** What must still be true for the target to mean the same thing: the text up to it, and what it covers. */
function basisOf(doc: Node, target: ComposeTarget): string {
  const upTo = doc.textBetween(0, Math.min(target.from, doc.content.size), "\n");
  const covered = target.to > target.from ? doc.textBetween(target.from, Math.min(target.to, doc.content.size), "\n") : "";
  return `${upTo.length}:${upTo.slice(-200)}|${covered}`;
}

export type Composer = ReturnType<typeof useComposer>;

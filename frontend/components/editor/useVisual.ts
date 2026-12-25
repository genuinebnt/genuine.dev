"use client";

import { useCallback, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { adminAiVisualLayouts } from "../../lib/admin/client";
import { aiErrorMessage } from "../../lib/editor/aiErrorMessage";
import { sectionAround } from "../../lib/editor/composeTargets";
import type { EditorFields } from "../../lib/editor/formState";
import { diagramProblem } from "../../lib/editor/proposalChecks";
import type { Renderer as MarkdownRenderer } from "../../lib/editor/renderWasm";
import { lintMermaid } from "../../lib/editor/rustTypes";
import { invalidReason, layoutReport, type Layout, type LayoutReport } from "../../lib/editor/visual";
import { applyAnswer, blockSpan } from "./applyAnswer";
import { trackRange, type TrackedRange } from "./extensions/aiSuggestion";
import { markdownBetween } from "./draftMarkdown";
import type { MenuIconName } from "../ui/menuIcons";

/** What "Make it visual" lays out: the blocks from `from` to `to`, named for the card by `heading`. */
export type VisualScope = { from: number; to: number; heading: string; whole: boolean };

/** `held` follows the scope through the author's edits, so a layout lands on the section it was made for. */
type Asked = { scope: VisualScope; original: string; held: TrackedRange };

export type VisualState =
  | { phase: "idle" }
  | { phase: "working"; asked: Asked }
  | { phase: "ready"; asked: Asked; layouts: Layout[]; reports: LayoutReport[]; rejected: { name: string; why: string }[]; chosen: number; wide: boolean; stale: boolean }
  | { phase: "failed"; asked: Asked; message: string };

/** The headings of the post, so the model reads a section in its place. */
export function outlineOf(doc: Node): string {
  const lines: string[] = [];
  doc.forEach((node) => {
    if (node.type.name === "heading") lines.push(`${"#".repeat(Number(node.attrs.level))} ${node.textContent}`);
  });
  return lines.join("\n");
}

/** The section the author means: the blocks they selected, the whole post, or the section around the caret. */
function scopeFor(editor: Editor, whole: boolean): VisualScope {
  const { doc, selection } = editor.state;
  if (whole) return { from: 0, to: doc.content.size, heading: "the whole post", whole: true };
  if (!selection.empty) {
    const [from, to] = blockSpan(doc, { mode: "replace", from: selection.from, to: selection.to });
    return { from, to, heading: "your selection", whole: false };
  }
  return { ...sectionAround(doc, selection.from), whole: false };
}

/**
 * "Make it visual" (AGENT-PLAN §65.4 C2): asks the server for two or three layouts of a section, keeps the ones the
 * catalogue and the renderer accept as a card, and writes one into the draft only when the author picks it, as a single undo step.
 */
export function useVisual(deps: {
  editor: Editor | null;
  renderer: MarkdownRenderer;
  fields: () => EditorFields;
  notify: (toast: { icon: MenuIconName; tone: string; text: string; detail?: string }) => void;
  aiFailed: (error: unknown) => void;
}) {
  const { editor, renderer, fields, notify, aiFailed } = deps;
  const [state, setState] = useState<VisualState>({ phase: "idle" });
  /** Only the newest request may land; an older answer arriving late is dropped. */
  const latest = useRef(0);

  /** Asks for layouts of what `scope` holds now. */
  const ask = useCallback(
    async (scope: VisualScope) => {
      if (!editor) return;
      const original = markdownBetween(editor.state.doc, renderer, scope.from, scope.to);
      if (!original) {
        notify({ icon: "alert", tone: "var(--warn)", text: "Nothing here to lay out", detail: "put the caret in a section with some text" });
        setState({ phase: "idle" });
        return;
      }
      const asked: Asked = { scope, original, held: trackRange(editor, scope, "visual") };
      const ticket = ++latest.current;
      setState({ phase: "working", asked });
      try {
        const answer = await adminAiVisualLayouts({ section: asked.original, title: fields().title, slug: fields().slug, outline: outlineOf(editor.state.doc) });
        if (ticket !== latest.current) return;
        const drawn = { render: (text: string) => renderer.render(text).html, lint: lintMermaid };
        const reasons = await Promise.all(answer.layouts.map(async (layout) => invalidReason(layout.markdown) ?? (await diagramProblem(layout.markdown, asked.original, drawn)).problem));
        if (ticket !== latest.current) return;
        const shown = answer.layouts.filter((_, index) => reasons[index] === null);
        const left = [...answer.rejected, ...answer.layouts.flatMap((layout, index) => (reasons[index] === null ? [] : [{ name: layout.name, why: reasons[index] }]))];
        if (shown.length === 0) {
          setState({ phase: "failed", asked, message: left[0] ? `Every layout was left out: ${left[0].why}.` : "The assistant had no layout to offer." });
          return;
        }
        const reports = shown.map((layout) => layoutReport(asked.original, layout, renderer.accessIssues(layout.markdown, asked.original)));
        setState({ phase: "ready", asked, layouts: shown, reports, rejected: left, chosen: Math.max(0, reports.findIndex((report) => report.ok)), wide: false, stale: false });
      } catch (error) {
        if (ticket !== latest.current) return;
        setState({ phase: "failed", asked, message: aiErrorMessage(error) });
        aiFailed(error);
      }
    },
    [editor, renderer, fields, notify, aiFailed],
  );

  /** Lays out the selection, the section around the caret, or (`whole`) the whole post. */
  const open = useCallback(
    (options: { whole?: boolean } = {}) => {
      if (editor) void ask(scopeFor(editor, options.whole ?? false));
    },
    [editor, ask],
  );

  const close = useCallback(() => {
    latest.current += 1;
    setState({ phase: "idle" });
  }, []);

  const retry = useCallback(() => {
    if (state.phase === "idle") return;
    const { from, to } = state.asked.held.now();
    void ask({ ...state.asked.scope, from, to });
  }, [state, ask]);

  const choose = useCallback((index: number) => setState((now) => (now.phase === "ready" ? { ...now, chosen: index } : now)), []);

  const toggleWide = useCallback(() => setState((now) => (now.phase === "ready" ? { ...now, wide: !now.wide } : now)), []);

  /** Writes layout `index` over the section, unless the draft changed under it or the layout did not pass its checks. */
  const use = useCallback(
    (index: number) => {
      if (!editor || state.phase !== "ready" || !state.reports[index]?.ok) return;
      const { from, to, changed } = state.asked.held.now();
      if (changed) {
        setState({ ...state, stale: true });
        return;
      }
      applyAnswer(editor, renderer, { mode: "replace", from, to }, state.layouts[index].markdown);
      setState({ phase: "idle" });
      notify({ icon: "star", tone: "var(--vio)", text: `Layout ${index + 1} used`, detail: "⌘Z undoes it" });
    },
    [editor, renderer, state, notify],
  );

  return { state, open, close, retry, choose, toggleWide, use };
}

export type Visual = ReturnType<typeof useVisual>;

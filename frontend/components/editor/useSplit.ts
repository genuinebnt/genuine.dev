"use client";

import { useCallback, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { adminAiSplitNames, adminSeriesSplit } from "../../lib/admin/client";
import { undoChange } from "../../lib/agent/journal";
import { aiErrorMessage } from "../../lib/editor/aiErrorMessage";
import type { EditorFields } from "../../lib/editor/formState";
import type { Renderer as MarkdownRenderer } from "../../lib/editor/renderWasm";
import { defaultSeriesName, fallbackTitle, planSplit, type SplitBlock, type SplitPart } from "../../lib/editor/split";
import { markdownBetween } from "./draftMarkdown";
import type { MenuIconName } from "../ui/menuIcons";

/** A part with the title and recap the assistant gave it; the author may change the title before anything is made. */
export type ProposedPart = SplitPart & { title: string; recap: string };

export type SplitState =
  | { phase: "idle" }
  | { phase: "working" }
  | { phase: "short"; reason: string }
  | { phase: "proposal"; basis: string; seriesName: string; parts: ProposedPart[]; editing: boolean; saving: boolean; error: string | null }
  | { phase: "made"; seriesName: string; count: number; journal: string | null; undone: boolean }
  | { phase: "failed"; message: string };

/** The post's top-level blocks as Markdown, each with the heading it is when it is one. */
function blocksOf(doc: Node, renderer: MarkdownRenderer): SplitBlock[] {
  const blocks: SplitBlock[] = [];
  let from = 0;
  doc.forEach((node) => {
    const to = from + node.nodeSize;
    const markdown = markdownBetween(doc, renderer, from, to);
    if (markdown) blocks.push({ markdown, heading: node.type.name === "heading" ? { level: Number(node.attrs.level), text: node.textContent } : null });
    from = to;
  });
  return blocks;
}

/**
 * "Split into a series" (AGENT-PLAN §65.4 C5): the editor cuts the post at its headings by rule, the server's model names each
 * part and writes its recap, and the author edits the titles. Accepting makes draft parts and a draft series; the post in the
 * editor is never touched and nothing is published. Undo takes the drafts and the series back.
 */
export function useSplit(deps: {
  editor: Editor | null;
  renderer: MarkdownRenderer;
  fields: () => EditorFields;
  holdsForeignWords: () => boolean;
  notify: (toast: { icon: MenuIconName; tone: string; text: string; detail?: string }) => void;
  aiFailed: (error: unknown) => void;
}) {
  const { editor, renderer, fields, holdsForeignWords, notify, aiFailed } = deps;
  const [state, setState] = useState<SplitState>({ phase: "idle" });
  const latest = useRef(0);

  const run = useCallback(async () => {
    if (!editor) return;
    const blocks = blocksOf(editor.state.doc, renderer);
    const plan = planSplit(blocks);
    if (plan.kind === "too-short") {
      setState({ phase: "short", reason: plan.reason });
      return;
    }
    const title = fields().title;
    const ticket = ++latest.current;
    setState({ phase: "working" });
    try {
      const answer = await adminAiSplitNames({ title, slug: fields().slug, parts: plan.parts.map((part) => ({ heading: part.heading ?? "", markdown: part.markdown })) });
      if (ticket !== latest.current) return;
      const parts = plan.parts.map((part, index) => ({ ...part, title: answer.parts[index]?.title ?? fallbackTitle(part, title, index), recap: answer.parts[index]?.recap ?? "" }));
      setState({ phase: "proposal", basis: blocks.map((block) => block.markdown).join("\n\n"), seriesName: defaultSeriesName(title), parts, editing: false, saving: false, error: null });
    } catch (error) {
      if (ticket !== latest.current) return;
      setState({ phase: "failed", message: aiErrorMessage(error) });
      aiFailed(error);
    }
  }, [editor, renderer, fields, aiFailed]);

  const reset = useCallback(() => {
    latest.current += 1;
    setState({ phase: "idle" });
  }, []);

  const change = useCallback((patch: (now: Extract<SplitState, { phase: "proposal" }>) => Partial<Extract<SplitState, { phase: "proposal" }>>) => {
    setState((now) => (now.phase === "proposal" ? { ...now, ...patch(now) } : now));
  }, []);

  const toggleEditing = useCallback(() => change((now) => ({ editing: !now.editing })), [change]);
  const setSeriesName = useCallback((seriesName: string) => change(() => ({ seriesName, error: null })), [change]);
  const setTitle = useCallback((index: number, title: string) => change((now) => ({ parts: now.parts.map((part, at) => (at === index ? { ...part, title } : part)), error: null })), [change]);

  /** Makes the drafts and the series, after checking the post is still the one the parts were cut from. */
  const create = useCallback(async () => {
    if (!editor || state.phase !== "proposal" || state.saving) return;
    const now = blocksOf(editor.state.doc, renderer)
      .map((block) => block.markdown)
      .join("\n\n");
    if (now !== state.basis) {
      setState({ phase: "failed", message: "The post changed since the parts were proposed." });
      return;
    }
    change(() => ({ saving: true, error: null }));
    const title = fields().title;
    try {
      const made = await adminSeriesSplit({
        name: state.seriesName.trim() || defaultSeriesName(title),
        description: "",
        parts: state.parts.map((part, index) => ({ title: part.title.trim() || fallbackTitle(part, title, index), recap: part.recap, body: part.markdown })),
        outside: holdsForeignWords(),
      });
      setState({ phase: "made", seriesName: made.series.name, count: state.parts.length, journal: made.journal, undone: false });
    } catch (error) {
      change(() => ({ saving: false, error: aiErrorMessage(error) }));
    }
  }, [editor, renderer, fields, holdsForeignWords, state, change]);

  const undo = useCallback(async () => {
    if (state.phase !== "made" || !state.journal || state.undone) return;
    try {
      await undoChange(state.journal);
      setState({ ...state, undone: true });
      notify({ icon: "undo", tone: "var(--dim)", text: "Split undone", detail: "the drafts and the series are gone" });
    } catch (error) {
      notify({ icon: "alert", tone: "var(--warn)", text: "That could not be undone", detail: aiErrorMessage(error) });
    }
  }, [state, notify]);

  return { state, run, reset, toggleEditing, setSeriesName, setTitle, create, undo };
}

export type Split = ReturnType<typeof useSplit>;

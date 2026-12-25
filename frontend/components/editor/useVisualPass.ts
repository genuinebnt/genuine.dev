"use client";

import { useCallback, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { adminAiVisualPass } from "../../lib/admin/client";
import { aiErrorMessage } from "../../lib/editor/aiErrorMessage";
import type { EditorFields } from "../../lib/editor/formState";
import { diagramProblem } from "../../lib/editor/proposalChecks";
import type { Renderer as MarkdownRenderer } from "../../lib/editor/renderWasm";
import { lintMermaid } from "../../lib/editor/rustTypes";
import { diagramHint, hasFigure, invalidReason, layoutReport, remember, visualCandidates, withoutRemembered, type LayoutReport } from "../../lib/editor/visual";
import { applyAnswer } from "./applyAnswer";
import { markdownBetween } from "./draftMarkdown";
import { outlineOf } from "./useVisual";
import type { MenuIconName } from "../ui/menuIcons";

const NEVER_KEY = "folio.visualPass.never";

/** One place the pass points at, with what to put there and what the checks say about it. */
export type PassPlace = {
  id: number;
  kind: string;
  why: string;
  /** The nearest heading above the block, for "after “Lock options”". */
  heading: string;
  original: string;
  markdown: string;
  report: LayoutReport;
  shown: boolean;
  outcome: "used" | "skipped" | "never" | null;
};

export type VisualPassState =
  | { phase: "idle" }
  | { phase: "working" }
  | { phase: "ready"; looked: number; asked: number; places: PassPlace[]; diagram: { heading: string; why: string; to: number } | null }
  | { phase: "failed"; message: string };

type Block = { from: number; to: number; heading: string; markdown: string };

/** The paragraphs and lists of the post (the blocks the pass may suggest for), each with its range and the heading above it. */
function surveyBlocks(doc: Node, renderer: MarkdownRenderer): Block[] {
  const found: Block[] = [];
  let heading = "the opening";
  let from = 0;
  doc.forEach((node) => {
    const to = from + node.nodeSize;
    if (node.type.name === "heading") heading = node.textContent;
    else if (["paragraph", "bulletList", "orderedList"].includes(node.type.name) && node.textContent.trim()) {
      found.push({ from, to, heading, markdown: markdownBetween(doc, renderer, from, to) });
    }
    from = to;
  });
  return found;
}

/** The post cut at its headings, each section's text and where it ends. */
function sectionsOf(doc: Node): { heading: string; markdown: string; to: number }[] {
  const sections: { heading: string; markdown: string; to: number }[] = [];
  let from = 0;
  doc.forEach((node) => {
    const to = from + node.nodeSize;
    if (node.type.name === "heading") sections.push({ heading: node.textContent, markdown: "", to });
    else if (sections.length > 0) {
      const section = sections[sections.length - 1];
      sections[sections.length - 1] = { ...section, markdown: `${section.markdown}\n\n${node.textContent}`, to };
    }
    from = to;
  });
  return sections;
}

function readNever(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(NEVER_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

/** The label on a place's "Use …" button: the kind of block the model named, kept short and plain. */
export function acceptLabel(kind: string): string {
  const word = kind.trim().toLowerCase().replace(/[^a-z -]/g, "").slice(0, 16).trim();
  return word ? `Use ${word}` : "Use it";
}

/** How many blocks of the post the editor's own rules think could read better as something richer. */
export function countCandidates(doc: Node, renderer: MarkdownRenderer): number {
  return withoutRemembered(visualCandidates(surveyBlocks(doc, renderer).map((block) => block.markdown)), readNever()).length;
}

/**
 * The visual pass (AGENT-PLAN §65.4 C3): the editor's own rules pick the blocks worth a look, the server's model confirms at most
 * three (the rule of three), and each goes into the draft only when the author takes it, as one undo step.
 */
export function useVisualPass(deps: {
  editor: Editor | null;
  renderer: MarkdownRenderer;
  fields: () => EditorFields;
  markdown: () => string;
  notify: (toast: { icon: MenuIconName; tone: string; text: string; detail?: string }) => void;
  aiFailed: (error: unknown) => void;
}) {
  const { editor, renderer, fields, markdown, notify, aiFailed } = deps;
  const [state, setState] = useState<VisualPassState>({ phase: "idle" });
  const latest = useRef(0);

  const run = useCallback(async () => {
    if (!editor) return;
    const { doc } = editor.state;
    const blocks = surveyBlocks(doc, renderer);
    const found = withoutRemembered(visualCandidates(blocks.map((block) => block.markdown)), readNever());
    const diagram = diagramHint(sectionsOf(doc), hasFigure(markdown()));
    const diagramAt = diagram ? { ...diagram, to: sectionsOf(doc).find((section) => section.heading === diagram.heading)?.to ?? doc.content.size } : null;
    const ticket = ++latest.current;
    if (found.length === 0) {
      setState({ phase: "ready", looked: doc.childCount, asked: 0, places: [], diagram: diagramAt });
      return;
    }
    setState({ phase: "working" });
    try {
      const answer = await adminAiVisualPass({ title: fields().title, slug: fields().slug, outline: outlineOf(doc), candidates: found.map((candidate, id) => ({ id, markdown: candidate.markdown })) });
      if (ticket !== latest.current) return;
      const drawn = { render: (text: string) => renderer.render(text).html, lint: lintMermaid };
      const unreadable = await Promise.all(answer.places.map(async (place) => (await diagramProblem(place.markdown, found[place.id]?.markdown ?? "", drawn)).problem !== null));
      if (ticket !== latest.current) return;
      const places = answer.places.flatMap((place, at) => {
        const candidate = found[place.id];
        const block = candidate ? blocks[candidate.index] : undefined;
        if (!candidate || !block || unreadable[at] || invalidReason(place.markdown) !== null) return [];
        const report = layoutReport(candidate.markdown, place, renderer.accessIssues(place.markdown, candidate.markdown));
        if (!report.ok) return [];
        return [{ id: place.id, kind: place.kind, why: place.why || candidate.reason, heading: block.heading, original: candidate.markdown, markdown: place.markdown, report, shown: false, outcome: null }];
      });
      setState({ phase: "ready", looked: doc.childCount, asked: found.length, places: places.map((place, index) => ({ ...place, shown: index === 0 })), diagram: diagramAt });
    } catch (error) {
      if (ticket !== latest.current) return;
      setState({ phase: "failed", message: aiErrorMessage(error) });
      aiFailed(error);
    }
  }, [editor, renderer, fields, markdown, aiFailed]);

  const reset = useCallback(() => {
    latest.current += 1;
    setState({ phase: "idle" });
  }, []);

  const update = useCallback(
    (id: number, change: Partial<PassPlace>) => setState((now) => (now.phase === "ready" ? { ...now, places: now.places.map((place) => (place.id === id ? { ...place, ...change } : place)) } : now)),
    [],
  );

  const toggle = useCallback((id: number) => setState((now) => (now.phase === "ready" ? { ...now, places: now.places.map((place) => (place.id === id ? { ...place, shown: !place.shown } : place)) } : now)), []);

  const skip = useCallback((id: number) => update(id, { outcome: "skipped", shown: false }), [update]);

  /** Skips the place and remembers the block, so a later pass does not suggest it again. */
  const never = useCallback(
    (id: number) => {
      if (state.phase !== "ready") return;
      const place = state.places.find((one) => one.id === id);
      if (!place) return;
      try {
        localStorage.setItem(NEVER_KEY, JSON.stringify(remember(readNever(), place.original)));
      } catch {
        // A browser that will not store it just asks about the block again next time.
      }
      update(id, { outcome: "never", shown: false });
    },
    [state, update],
  );

  /** Writes the place's block over the original, found by its words so an edit above it does not matter. */
  const use = useCallback(
    (id: number) => {
      if (!editor || state.phase !== "ready") return;
      const place = state.places.find((one) => one.id === id);
      if (!place || !place.report.ok) return;
      const block = surveyBlocks(editor.state.doc, renderer).find((one) => one.markdown === place.original);
      if (!block) {
        notify({ icon: "alert", tone: "var(--warn)", text: "That block changed since", detail: "run the visual pass again" });
        update(id, { outcome: "skipped", shown: false });
        return;
      }
      applyAnswer(editor, renderer, { mode: "replace", from: block.from, to: block.to }, place.markdown);
      update(id, { outcome: "used", shown: false });
      notify({ icon: "star", tone: "var(--vio)", text: "Block replaced", detail: "⌘Z undoes it" });
    },
    [editor, renderer, state, notify, update],
  );

  return { state, run, reset, toggle, skip, never, use };
}

export type VisualPass = ReturnType<typeof useVisualPass>;

"use client";

import { useCallback, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { mixText, parseVersions, SUGGEST_INSTRUCTION, togglePick, type Pick } from "../../lib/editor/suggest";
import { recordOutcome } from "../../lib/admin/outcomes";
import type { Renderer as MarkdownRenderer } from "../../lib/editor/renderWasm";
import { applyAnswer, blockSpan } from "./applyAnswer";
import { blocksAround } from "./useComposer";

type Range = { from: number; to: number };

/** What a set of versions is counted as among the accepted and rejected answers. */
const SUGGESTED = "Suggest";

export type SuggestState =
  | { phase: "idle" }
  | { phase: "working"; range: Range; original: string }
  | { phase: "ready"; range: Range; original: string; versions: string[]; chosen: number; mix: Pick[] | null; stale: boolean; tweaks: string[] }
  | { phase: "failed"; range: Range; original: string; message: string };

/** What the selection says now: its words inside one block, the blocks' Markdown across several. */
function textOf(doc: Node, renderer: MarkdownRenderer, range: Range): string {
  const $from = doc.resolve(range.from);
  if ($from.sameParent(doc.resolve(range.to)) && $from.parent.isTextblock) return doc.textBetween(range.from, range.to);
  const [from, to] = blockSpan(doc, { mode: "replace", ...range });
  try {
    return renderer.serialize(doc.cut(from, to)).trim();
  } catch {
    return doc.textBetween(from, to, "\n\n");
  }
}

/**
 * Suggest (S2): one call that returns three versions of the selection, shown on a card to pick, mix or tweak. Nothing is
 * written until the author uses one, and a version whose `:::` block the renderer's linter rejects is never offered.
 */
export function useSuggest(deps: {
  editor: Editor | null;
  renderer: MarkdownRenderer;
  ask: (instruction: string, text: string, around?: { before: string; after: string }) => Promise<string>;
  aiFailed: (error: unknown) => void;
  notify: (toast: { icon: string; tone: string; text: string; detail?: string }) => void;
}) {
  const { editor, renderer, ask, aiFailed, notify } = deps;
  const [state, setState] = useState<SuggestState>({ phase: "idle" });
  /** Only the newest request may land; an older answer arriving late is dropped. */
  const latest = useRef(0);

  const run = useCallback(
    async (range: Range, tweaks: string[] = []) => {
      if (!editor || range.to <= range.from) return;
      const original = textOf(editor.state.doc, renderer, range);
      const ticket = ++latest.current;
      setState({ phase: "working", range, original });
      try {
        const instruction = tweaks.length ? `${SUGGEST_INSTRUCTION} Also: ${tweaks.join("; ")}.` : SUGGEST_INSTRUCTION;
        const answer = await ask(instruction, original, blocksAround(editor.state.doc, renderer, range.from, range.to));
        if (ticket !== latest.current) return;
        const parsed = parseVersions(answer, original);
        const versions = parsed?.filter((version) => !renderer.render(version).directives.some((issue) => issue.severity === "error"));
        if (!versions || versions.length < 2) {
          setState({ phase: "failed", range, original, message: parsed ? "The versions had a broken block the linter would not pass. Nothing was changed." : "The assistant did not give three versions. Nothing was changed." });
          return;
        }
        setState({ phase: "ready", range, original, versions, chosen: 0, mix: null, stale: false, tweaks });
      } catch (error) {
        if (ticket !== latest.current) return;
        setState({ phase: "failed", range, original, message: error instanceof Error ? error.message : "The request failed" });
        aiFailed(error);
      }
    },
    [editor, renderer, ask, aiFailed],
  );

  const close = useCallback(() => {
    latest.current += 1;
    if (state.phase === "ready") recordOutcome(SUGGESTED, "rejected");
    setState({ phase: "idle" });
  }, [state.phase]);

  const choose = useCallback((chosen: number) => setState((now) => (now.phase === "ready" ? { ...now, chosen } : now)), []);
  const startMix = useCallback(() => setState((now) => (now.phase === "ready" ? { ...now, mix: [] } : now)), []);
  const endMix = useCallback(() => setState((now) => (now.phase === "ready" ? { ...now, mix: null } : now)), []);
  const pick = useCallback((entry: Pick) => setState((now) => (now.phase === "ready" && now.mix ? { ...now, mix: togglePick(now.mix, entry) } : now)), []);
  const clearMix = useCallback(() => setState((now) => (now.phase === "ready" && now.mix ? { ...now, mix: [] } : now)), []);

  /** Writes the chosen version (or the mix) over the selection, unless the text changed since it was asked about. */
  const use = useCallback(() => {
    if (!editor || state.phase !== "ready") return;
    const text = state.mix ? mixText(state.versions, state.mix) : state.versions[state.chosen];
    if (!text) return;
    if (textOf(editor.state.doc, renderer, state.range) !== state.original) {
      setState({ ...state, stale: true });
      return;
    }
    applyAnswer(editor, renderer, { mode: "replace", ...state.range }, text);
    recordOutcome(SUGGESTED, "accepted");
    setState({ phase: "idle" });
    notify({ icon: "✦", tone: "var(--vio)", text: "Selection replaced", detail: "⌘Z undoes it" });
  }, [editor, renderer, state, notify]);

  const tweak = useCallback(
    (extra: string) => {
      if (state.phase === "ready") void run(state.range, [...state.tweaks, extra]);
    },
    [state, run],
  );

  return { state, run, close, choose, startMix, endMix, pick, clearMix, use, tweak };
}

export type Suggest = ReturnType<typeof useSuggest>;

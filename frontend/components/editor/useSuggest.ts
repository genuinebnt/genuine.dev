"use client";

import { useCallback, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { runAction } from "../../lib/actions/registry";
import { mixText, parseVersions, SUGGEST_INSTRUCTION, togglePick, type Pick } from "../../lib/editor/suggest";
import { codeFromAnswer } from "../../lib/editor/codeActions";
import { recordOutcome } from "../../lib/admin/outcomes";
import type { Renderer as MarkdownRenderer } from "../../lib/editor/renderWasm";
import { inlineAnswer, rangeMarkdown, withoutEdgeSpaces } from "./aiTasks";
import { applyAnswer, blockSpan } from "./applyAnswer";
import { trackRange, type TrackedRange } from "./extensions/aiSuggestion";
import { blocksAround, markdownBetween } from "./useComposer";
import { failureWords } from "../../lib/failureWords";
import type { MenuIconName } from "../ui/menuIcons";

type Range = { from: number; to: number };

/** What a set of versions is counted as among the accepted and rejected answers. */
const SUGGESTED = "Suggest";

/** How a version is written into the draft: as code, as words inside one block, or as whole blocks. */
type Form = "code" | "words" | "blocks";

/** The text the versions are of: the same range is what the model reads and what a version replaces. */
type Passage = { range: Range; form: Form; original: string };

type Asked = Passage & { held: TrackedRange };

export type SuggestState =
  | { phase: "idle" }
  | { phase: "working"; asked: Asked }
  | { phase: "ready"; asked: Asked; versions: string[]; chosen: number; mix: Pick[] | null; stale: boolean; tweaks: string[] }
  | { phase: "failed"; asked: Asked; message: string };

/**
 * The passage a selection is asked about: code or words inside one block, without the spaces at their ends (they are trimmed from an
 * answer), and anything wider as the whole blocks it touches.
 */
function passageAt(draft: { editor: Editor; renderer: MarkdownRenderer }, selection: Range): Passage {
  const { doc } = draft.editor.state;
  const $from = doc.resolve(selection.from);
  if ($from.sameParent(doc.resolve(selection.to)) && $from.parent.isTextblock) {
    const range = withoutEdgeSpaces(doc, selection);
    if ($from.parent.type.name === "codeBlock") return { range, form: "code", original: doc.textBetween(range.from, range.to) };
    return { range, form: "words", original: rangeMarkdown(draft, doc, range) };
  }
  const [from, to] = blockSpan(doc, { mode: "replace", ...selection });
  return { range: { from, to }, form: "blocks", original: markdownBetween(doc, draft.renderer, from, to) };
}

/** Whether a version can be written where the passage is, and adds nothing that runs or calls another site. */
function fits(renderer: MarkdownRenderer, { form, original }: Passage, version: string): boolean {
  if (form === "code") return true;
  if (renderer.proposalProblems(version, original).length > 0) return false;
  return form === "words" ? Array.isArray(inlineAnswer({ renderer }, version)) : !renderer.render(version).directives.some((issue) => issue.severity === "error");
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
  notify: (toast: { icon: MenuIconName; tone: string; text: string; detail?: string }) => void;
}) {
  const { editor, renderer, ask, aiFailed, notify } = deps;
  const [state, setState] = useState<SuggestState>({ phase: "idle" });
  /** Only the newest request may land; an older answer arriving late is dropped. */
  const latest = useRef(0);

  const run = useCallback(
    async (selection: Range, tweaks: string[] = []) => {
      if (!editor || selection.to <= selection.from) return;
      const passage = passageAt({ editor, renderer }, selection);
      const { range, original } = passage;
      if (!original.trim()) return;
      const asked: Asked = { ...passage, held: trackRange(editor, range, "suggest") };
      const ticket = ++latest.current;
      setState({ phase: "working", asked });
      try {
        const task = passage.form === "words" ? `${SUGGEST_INSTRUCTION} Each version is a single paragraph.` : SUGGEST_INSTRUCTION;
        const instruction = tweaks.length ? `${task} Also: ${tweaks.join("; ")}.` : task;
        const answer = await ask(instruction, original, blocksAround(editor.state.doc, renderer, range.from, range.to));
        if (ticket !== latest.current) return;
        const parsed = parseVersions(answer, original);
        const versions = parsed?.map((version) => (passage.form === "code" ? codeFromAnswer(version) : version)).filter((version) => fits(renderer, passage, version));
        if (!versions || versions.length < 2) {
          setState({ phase: "failed", asked, message: parsed ? "The versions would not fit in place of this text. Nothing was changed." : "The assistant did not give three versions. Nothing was changed." });
          return;
        }
        setState({ phase: "ready", asked, versions, chosen: 0, mix: null, stale: false, tweaks });
      } catch (error) {
        if (ticket !== latest.current) return;
        setState({ phase: "failed", asked, message: failureWords(error, "The request failed") });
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
    const { form, held } = state.asked;
    const { from, to, changed } = held.now();
    if (changed) {
      setState({ ...state, stale: true });
      return;
    }
    if (form === "blocks") applyAnswer(editor, renderer, { mode: "replace", from, to }, text);
    else {
      const content = form === "code" ? [{ type: "text", text }] : inlineAnswer({ renderer }, text);
      if (typeof content === "string") return;
      runAction("editor.putIn", { from, to, content });
    }
    recordOutcome(SUGGESTED, "accepted");
    setState({ phase: "idle" });
    notify({ icon: "star", tone: "var(--vio)", text: "Selection replaced", detail: "⌘Z undoes it" });
  }, [editor, renderer, state, notify]);

  const tweak = useCallback(
    (extra: string) => {
      if (state.phase === "ready") void run(state.asked.held.now(), [...state.tweaks, extra]);
    },
    [state, run],
  );

  /** Asks again about the same passage, where it is now. */
  const retry = useCallback(() => {
    if (state.phase === "failed") void run(state.asked.held.now());
  }, [state, run]);

  return { state, run, close, choose, startMix, endMix, pick, clearMix, use, tweak, retry };
}

export type Suggest = ReturnType<typeof useSuggest>;

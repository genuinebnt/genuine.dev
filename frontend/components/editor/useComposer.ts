"use client";

import { useCallback, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { adminAiCompose, adminCheckProposal, type AiComposeOut } from "../../lib/admin/client";
import { aNoun, kindById } from "../../lib/editor/blockKinds";
import { describeAttempt, verdictOf, type Verdict } from "../../lib/editor/compose";
import { keepSentence, type MeaningDelta } from "../../lib/editor/convert";
import { answerThatPasses, type Checking } from "../../lib/editor/proposalChecks";
import { lintMermaid } from "../../lib/editor/rustTypes";
import { changeOfMeaning, isOfKind, offencesOf, writeKind } from "../../lib/editor/writeKind";
import { tryToy } from "../../lib/toy/trial";
import type { EditorFields } from "../../lib/editor/formState";
import type { AccessIssue, Renderer as MarkdownRenderer } from "../../lib/editor/renderWasm";
import { recordOutcome } from "../../lib/admin/outcomes";
import { postBrief } from "../../lib/editor/postBrief";
import { applyAnswer, blockSpan } from "./applyAnswer";
import { trackRange, type TrackedRange } from "./extensions/aiSuggestion";
import { failureWords } from "../../lib/failureWords";
import type { MenuIconName } from "../ui/menuIcons";

/** Where an answer goes. A range with `from === to` inserts; a wider one replaces what it covers. */
export type ComposeTarget = { mode: "insert" | "replace"; from: number; to: number };

/** Where the answer goes now, and whether what it was written against has changed since it was asked for. */
export function targetNow({ target, held }: { target: ComposeTarget; held: TrackedRange }): ComposeTarget & { changed: boolean } {
  const { from, to, changed } = held.now();
  // Words deleted meanwhile leave a point: an answer is inserted there, never written over whatever surrounds it.
  return { mode: from < to ? target.mode : "insert", from, to, changed };
}

/** Looks at an answer before it is shown and returns what is wrong with it, in words; none means nothing to say. */
export type Verify = (answer: string) => string[];

/**
 * What a run asks beyond the instruction: whether the answer must keep the words, any extra check of it, and, for "turn this into a
 * block", the kind it becomes, which the answer then is or there is none; `bare` when nothing else was asked, so that an exact conversion
 * does it. `words` are the selected words when `target` is wider than the selection, as it is when an ask is repeated. `keptTo` sends an
 * answer that did more than was asked back to the model.
 */
export type RunOptions = { keepsWords?: boolean; verify?: Verify; block?: string; bare?: boolean; words?: string; keptTo?: KeptTo };
export type KeptTo = (original: string, answer: string) => string | null;

/** `target` covers whole blocks when it replaces: the text the model is shown (`selection`) and the text its answer takes the place of are the same. */
type Asked = { target: ComposeTarget; held: TrackedRange; /** The author's selection, when it was only part of those blocks. */ words?: string; instruction: string; selection: string; before: string; after: string; /** All of the draft on either side, which decides whether a heading level fits. */ around: { head: string; tail: string }; keepsWords: boolean; verify?: Verify; block?: string; keptTo?: KeptTo };

/** What the card checks about an answer before it can be taken (AGENT-PLAN §65.4 C4). */
export type Checked = {
  /** The renderer's verdict (the linter, W11). */
  verdict: Verdict;
  /** What the answer adds to the draft's accessibility and motion problems (W21). */
  audit: AccessIssue[];
  /** The sentences the answer dropped or added against the text it replaces; `null` when it replaces nothing, or when they cannot be told apart. */
  meaning: MeaningDelta | null;
  /** What the run's own `verify` found in the answer (for example a quote that is not in the code); shown, not blocking. */
  notes: string[];
};

export type ComposeState =
  | { phase: "idle" }
  | { phase: "working"; asked: Asked; /** What of the answer is being checked, once there is one. */ checking?: Checking }
  | ({ phase: "ready"; asked: Asked; result: AiComposeOut; summary: string; stale: boolean } & Checked)
  | { phase: "failed"; asked: Asked; message: string };

/** The draft with `text` where the answer goes. */
const inPlace = ({ around }: Asked, text: string) => [around.head, text, around.tail].filter(Boolean).join("\n\n");

/** The three checks on `markdown` as an answer to `asked`. */
function checkAnswer(renderer: MarkdownRenderer, asked: Asked, markdown: string, diagnostics: { line: number; message: string }[]): Checked {
  const replaces = asked.target.mode === "replace" && asked.selection.trim() !== "";
  return {
    verdict: verdictOf(diagnostics),
    audit: renderer.accessIssues(inPlace(asked, markdown), inPlace(asked, asked.selection)),
    meaning: replaces ? changeOfMeaning(renderer, asked.selection, markdown) : null,
    notes: asked.verify?.(markdown) ?? [],
  };
}

/** Whether an answer may be accepted: a block the renderer cannot show never is; an accessibility problem is the author's call and stays in Checks. */
export function mayAccept(state: Extract<ComposeState, { phase: "ready" }>): boolean {
  return state.verdict.kind === "verified";
}

/** What the composer's answers are counted as among the accepted and rejected ones. */
const COMPOSED = "Write a block";

/** How many top-level blocks on each side of the caret the model is shown. */
const NEIGHBOURS = 2;

/** The Markdown of the blocks in `from`–`to`, or their text when the slice will not serialise. */
export function markdownBetween(doc: Node, renderer: MarkdownRenderer, from: number, to: number): string {
  if (to <= from) return "";
  try {
    return renderer.serialize(doc.cut(from, to)).trim();
  } catch {
    return doc.textBetween(from, to, "\n\n");
  }
}

/** A replacement widened to the whole top-level blocks it touches; an insertion as it is. */
function wholeBlocks(doc: Node, place: ComposeTarget): ComposeTarget {
  if (place.mode === "insert") return place;
  const [from, to] = blockSpan(doc, place);
  return { mode: "replace", from, to };
}

/** The words `place` covers when that is less than the text of the blocks in `target`. */
function partOf(doc: Node, place: ComposeTarget, target: ComposeTarget): string | undefined {
  const read = ({ from, to }: ComposeTarget) => doc.textBetween(from, to, "\n").trim();
  const words = read(place);
  return target.mode === "replace" && words && words !== read(target) ? words : undefined;
}

const QUOTED_CHARS = 300;

/** Tells the model that its answer takes the place of all the text, though the author pointed at `words` in it. */
function onlyThere(words: string): string {
  const quoted = words.length > QUOTED_CHARS ? `${words.slice(0, QUOTED_CHARS)}…` : words;
  return `This is about “${quoted}” in the text. Leave the rest as it is, and answer with the whole text, not only that part.`;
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
  notify: (toast: { icon: MenuIconName; tone: string; text: string; detail?: string }) => void;
  aiFailed: (error: unknown) => void;
}) {
  const { editor, renderer, fields, markdown, notify, aiFailed } = deps;
  const [state, setState] = useState<ComposeState>({ phase: "idle" });
  /** Only the newest request may land; an older answer arriving late is dropped. */
  const latest = useRef(0);

  const run = useCallback(
    async (instruction: string, place: ComposeTarget, options: RunOptions = {}) => {
      if (!editor || !instruction.trim()) return;
      const doc = editor.state.doc;
      const target = wholeBlocks(doc, place);
      const { before, after } = blocksAround(doc, renderer, target.from, target.to);
      const selection = target.mode === "replace" ? markdownBetween(doc, renderer, target.from, target.to) || doc.textBetween(target.from, target.to, "\n") : "";
      const words = options.words ?? partOf(doc, place, target);
      const asked: Asked = { target, held: trackRange(editor, target, "composer"), words, instruction: instruction.trim(), selection, before, after, around: { head: markdownBetween(doc, renderer, 0, target.from), tail: markdownBetween(doc, renderer, target.to, doc.content.size) }, keepsWords: options.keepsWords ?? false, verify: options.verify, block: options.block, keptTo: options.keptTo };
      const ticket = ++latest.current;
      setState({ phase: "working", asked });
      try {
        const request = {
          instruction: words && !options.block ? `${asked.instruction}\n${onlyThere(words)}` : asked.instruction,
          selection,
          before,
          after,
          document: markdown(),
          meta: postBrief(fields()),
        };
        const { block } = options;
        const written = block
          ? await writeKind(async (task, text) => (await adminAiCompose({ ...request, instruction: task, selection: text, text_only: true })).markdown.trim(), renderer, { source: selection, to: block, question: asked.instruction, bare: options.bare }, () => ticket !== latest.current)
          : null;
        if (ticket !== latest.current) return;
        if (block && written && !written.ok) throw new Error(`It could not be written as ${aNoun(block)}: ${written.problems[0]}`);
        // Before anything previews it: an answer that would run or call out is not shown at all.
        const safe = (answer: AiComposeOut) => {
          const refused = offencesOf(renderer, answer.markdown, asked.selection);
          if (refused.length > 0) throw new Error(`The answer was not used: it would have added ${refused.join("; ")}`);
          if (block && !isOfKind(answer.markdown, block)) throw new Error(`The answer was not used: it was not ${aNoun(block)}`);
          return answer;
        };
        const first: AiComposeOut = written?.ok
          ? { markdown: written.block, diagnostics: renderer.render(written.block).diagnostics, attempts: written.tries, directives: block && kindById(block)?.directive ? [block] : [] }
          : await adminAiCompose(request);
        if (ticket !== latest.current) return;
        const { answer: result, passed, corrections } = await answerThatPasses(
          safe(first),
          asked.selection,
          { render: (text) => renderer.render(text).html, lint: lintMermaid, run: adminCheckProposal, tryToy, keptTo: (answer) => asked.keptTo?.(asked.selection, answer) ?? null },
          async (previous) => safe(await adminAiCompose({ ...request, previous })),
          (checking) => ticket === latest.current && setState({ phase: "working", asked, checking }),
        );
        if (ticket !== latest.current) return;
        if (target.mode === "replace" && result.markdown.trim() === asked.selection.trim()) {
          setState({ phase: "idle" });
          return notify({ icon: "check", tone: "var(--grn)", text: "Nothing to change", detail: "the model left it as it is" });
        }
        setState({
          phase: "ready",
          asked,
          result,
          ...checkAnswer(renderer, asked, result.markdown, result.diagnostics),
          summary: [describeAttempt(result.directives, result.attempts + corrections), ...passed].join(" · "),
          stale: false,
        });
      } catch (error) {
        if (ticket !== latest.current) return;
        setState({ phase: "failed", asked, message: failureWords(error, "The request failed") });
        aiFailed(error);
      }
    },
    [editor, renderer, fields, markdown, notify, aiFailed],
  );

  const discard = useCallback(() => {
    latest.current += 1;
    if (state.phase === "ready") recordOutcome(COMPOSED, "rejected");
    setState({ phase: "idle" });
  }, [state.phase]);

  /** Asks again, with `extra` ("shorter") added to the first instruction when the author tweaks: what they ask for then goes before the first ask's limits. */
  const retry = useCallback(
    (extra?: string) => {
      if (state.phase === "idle") return;
      const { asked } = state;
      const { mode, from, to } = targetNow(asked);
      void run(extra?.trim() ? `${asked.instruction}. Also: ${extra.trim()}` : asked.instruction, { mode, from, to }, { keepsWords: asked.keepsWords, verify: asked.verify, block: asked.block, words: asked.words, keptTo: extra?.trim() ? undefined : asked.keptTo });
    },
    [state, run],
  );

  /** Puts a sentence the answer dropped back into it, and checks the answer again. */
  const keep = useCallback(
    (sentence: string) => {
      if (state.phase !== "ready") return;
      const markdownAnswer = keepSentence(state.result.markdown, sentence);
      const diagnostics = renderer.render(markdownAnswer).diagnostics;
      setState({ ...state, result: { ...state.result, markdown: markdownAnswer, diagnostics }, ...checkAnswer(renderer, state.asked, markdownAnswer, diagnostics) });
    },
    [state, renderer],
  );

  const accept = useCallback((where: "here" | "below" = "here") => {
    if (!editor || state.phase !== "ready" || !mayAccept(state)) return;
    // The answer was written against the words as they were: edits elsewhere only move it, edits to them make it stale.
    const { changed, ...target } = targetNow(state.asked);
    if (changed) {
      setState({ ...state, stale: true });
      return;
    }
    applyAnswer(editor, renderer, target, state.result.markdown, where);
    recordOutcome(COMPOSED, "accepted");
    setState({ phase: "idle" });
    notify({ icon: "star", tone: "var(--vio)", text: target.mode === "replace" && where === "here" ? "Selection replaced" : "Block inserted", detail: "⌘Z undoes it" });
  }, [editor, renderer, state, notify]);

  return { state, run, retry, keep, accept, discard };
}

export type Composer = ReturnType<typeof useComposer>;

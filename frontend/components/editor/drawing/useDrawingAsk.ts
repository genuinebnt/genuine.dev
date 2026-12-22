"use client";

import type { Editor } from "@tiptap/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { askFlow, previewProposal, type FlowPart, type FlowProposal } from "../../../lib/editor/askFlow";
import { writeRecipe } from "../../../lib/editor/drawingRecipe";
import { loadedRenderer, type FlowEdit } from "../../../lib/editor/renderWasm";
import type { Ask } from "../../../lib/editor/repairLoop";
import { motionIsReduced, motionScale } from "../../../lib/motion";
import { blocksAround } from "../useComposer";

export type DrawingSource = { name: string; source: string };

/** Where asking about a drawing has got to. Only "Keep" and "Use the new one" write to the post. */
export type AskPhase =
  | { name: "idle"; say?: string; note?: string; /** What Undo goes back to, while the block still reads `after`. */ undo?: { before: DrawingSource; after: string }; /** A question the drawing can only answer by being drawn again whole. */ whole?: string }
  | { name: "work"; now: string }
  /** The changes come in one at a time, each moving the drawing. */
  | { name: "show"; proposal: FlowProposal; shown: number }
  | { name: "ready"; proposal: FlowProposal; ticked: ReadonlySet<number>; before: boolean }
  /** An old drawing beside the one its recipe draws. */
  | { name: "compare"; block: string; missing: string[]; question: string | null };

/** Long enough for one change to land before the next starts. */
const SHOW_MS = 620;

const UNCHANGED = "Nothing was changed.";

/** Asks about the drawing block at `getPos()`, and keeps what comes back until it is kept or thrown away. */
export function useDrawingAsk({ editor, getPos, drawing, write }: { editor: Editor; getPos: () => number | undefined; drawing: DrawingSource; write: (next: DrawingSource) => void }) {
  const [phase, setPhase] = useState<AskPhase>({ name: "idle" });
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  // An answer is about the drawing it was asked of. Once the source is edited under it, it no longer fits.
  const asked = phase.name === "show" || phase.name === "ready" ? phase.proposal.base : null;
  useEffect(() => {
    if (asked !== null && asked !== drawing.source) setPhase({ name: "idle", note: "The drawing was edited, so that answer no longer fits." });
  }, [asked, drawing.source]);

  /** Runs one request; `work` gets a model that says so when it is asked to put something right. */
  const request = useCallback(
    async (now: string, work: (ask: Ask, abandoned: () => boolean) => Promise<AskPhase>) => {
      const pos = getPos();
      const node = pos === undefined ? null : editor.state.doc.nodeAt(pos);
      if (pos === undefined || !node) return;
      running.current?.abort();
      const controller = new AbortController();
      running.current = controller;
      const { signal } = controller;
      const { assist } = editor.storage.bridge;
      const around = blocksAround(editor.state.doc, loadedRenderer(), pos, pos + node.nodeSize);
      let calls = 0;
      const ask: Ask = (instruction, text) => {
        calls += 1;
        if (calls > 1 && !signal.aborted) setPhase({ name: "work", now: "Putting right what the drawing check found" });
        return assist.ask(instruction, text, around, signal);
      };
      setPhase({ name: "work", now });
      try {
        const next = await work(ask, () => signal.aborted);
        if (!signal.aborted) setPhase(next);
      } catch (error) {
        if (signal.aborted) return;
        assist.failed(error);
        setPhase({ name: "idle", note: `The AI did not answer. ${UNCHANGED}` });
      }
    },
    [editor, getPos],
  );

  const askRecipe = useCallback(
    (block: string, question: string, part: FlowPart | null) =>
      request("Reading the drawing and the text around it", async (ask, abandoned) => {
        const answer = await askFlow(ask, loadedRenderer(), block, question, part, abandoned);
        if (!answer.ok) return { name: "idle", note: `${unusable(answer.problems[0])} ${UNCHANGED}` };
        const { proposal } = answer;
        if (proposal.changes.length === 0) return { name: "idle", say: proposal.answer };
        return motionIsReduced() ? ready(proposal) : { name: "show", proposal, shown: 0 };
      }),
    [request],
  );

  const run = useCallback(
    (question: string | null, part: FlowPart | null) => {
      if (drawing.name === "flow") return question ? askRecipe(drawing.source, question, part) : undefined;
      return request("Writing down its boxes and arrows", async (ask, abandoned) => {
        const recipe = await writeRecipe(ask, loadedRenderer(), drawing.source, abandoned);
        if (recipe.kind === "written") return { name: "compare", block: recipe.block, missing: recipe.missing, question };
        if (recipe.kind === "failed") return { name: "idle", note: `Its boxes and arrows could not be written down. ${UNCHANGED}`, whole: question ?? undefined };
        return { name: "idle", note: `This is ${recipe.what}, not boxes and arrows, so it can only be drawn again as a whole.`, whole: question ?? undefined };
      });
    },
    [drawing, askRecipe, request],
  );

  useEffect(() => {
    if (phase.name !== "show") return;
    const { proposal, shown } = phase;
    const more = shown < proposal.changes.length;
    const timer = window.setTimeout(() => setPhase(more ? { name: "show", proposal, shown: shown + 1 } : ready(proposal)), (shown === 0 ? SHOW_MS / 4 : SHOW_MS) * motionScale());
    return () => window.clearTimeout(timer);
  }, [phase]);

  const preview = useMemo(() => {
    if (phase.name === "show") return previewProposal(loadedRenderer(), phase.proposal, firstOf(phase.shown));
    return phase.name === "ready" ? previewProposal(loadedRenderer(), phase.proposal, phase.ticked) : null;
  }, [phase]);

  const put = (next: DrawingSource, note: string) => {
    write(next);
    setPhase({ name: "idle", note, undo: { before: drawing, after: next.source } });
  };
  return {
    phase,
    preview,
    run,
    stop: () => {
      running.current?.abort();
      setPhase({ name: "idle", note: `Stopped. ${UNCHANGED}` });
    },
    tick: (index: number, on: boolean) => {
      if (phase.name !== "ready") return;
      const ticked = new Set(phase.ticked);
      if (on) ticked.add(index);
      else ticked.delete(index);
      setPhase({ ...phase, ticked });
    },
    peek: () => phase.name === "ready" && setPhase({ ...phase, before: !phase.before }),
    discard: () => setPhase({ name: "idle", note: UNCHANGED }),
    keep: () => {
      if (phase.name === "ready" && preview && preview.made > 0) put({ name: "flow", source: preview.edited.block }, preview.made === 1 ? "1 change kept." : `${preview.made} changes kept.`);
    },
    /** Makes changes that need no model, such as a number the text now says differently. */
    apply: (edits: FlowEdit[], note: string) => {
      const made = loadedRenderer().editFlow(drawing.source, edits);
      if ("error" in made || made.ok.outcomes.some((outcome) => "refused" in outcome)) setPhase({ name: "idle", note: `The drawing could not take that. ${UNCHANGED}` });
      else put({ name: "flow", source: made.ok.block }, note);
    },
    /** Takes the new drawing in place of the old picture, and goes on with what was asked. */
    useNew: () => {
      if (phase.name !== "compare") return;
      put({ name: "flow", source: phase.block }, "Now each box can be tapped.");
      if (phase.question) void askRecipe(phase.block, phase.question, null);
    },
    undo: () => {
      if (phase.name !== "idle" || phase.undo?.after !== drawing.source) return;
      write(phase.undo.before);
      setPhase({ name: "idle", note: "Undone." });
    },
  };
}

/** Why an answer was thrown away; how it should have been written is between the model and the check. */
const unusable = (problem: string) => (/JSON|neither words/.test(problem) ? "The AI's answer could not be read. Ask again, or in other words." : `The answer does not fit this drawing: ${problem}.`);
const firstOf = (count: number) => new Set(Array.from({ length: count }, (_, index) => index));
const ready = (proposal: FlowProposal): AskPhase => ({ name: "ready", proposal, ticked: firstOf(proposal.changes.length), before: false });

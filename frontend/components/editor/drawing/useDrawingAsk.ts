"use client";

import type { Editor } from "@tiptap/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { askBlock, numbersNotSaid, type AskedPart, type BlockProposal, type Eyes } from "../../../lib/editor/askBlock";
import { flowParts } from "../../../lib/editor/askFlow";
import { isPicture } from "../../../lib/editor/askKinds";
import { aNoun, kindById, kindOf, nounOf } from "../../../lib/editor/blockKinds";
import { kindAsked } from "../../../lib/editor/kindAsked";
import { runAction } from "../../../lib/actions/registry";
import { isDrawing } from "../extensions/drawingAsk";
import { looksLikeBoxes } from "../../../lib/editor/askSvg";
import { writeRecipe } from "../../../lib/editor/drawingRecipe";
import { loadedRenderer, type FlowEdit } from "../../../lib/editor/renderWasm";
import type { SeeingAsk } from "../../../lib/editor/repairLoop";
import { failureWords } from "../../../lib/failureWords";
import { motionIsReduced, motionScale } from "../../../lib/motion";
import { sectionAround } from "../sectionAround";
import { pictureOf } from "./pictureOf";

export type DrawingSource = { name: string; source: string };

/** A proposal, and for each of its changes the numbers in it that nothing around the block says. */
type Checked = BlockProposal & { notSaid: string[][] };

/** Where asking about a drawing has got to. Only "Keep" and "Use the new one" write to the post. */
export type AskPhase =
  | { name: "idle"; say?: string; note?: string; /** What Undo goes back to, while the block still reads `after`. */ undo?: { before: DrawingSource; after: string } }
  | { name: "work"; now: string }
  /** The changes come in one at a time, each moving the drawing. */
  | { name: "show"; proposal: Checked; shown: number }
  | { name: "ready"; proposal: Checked; ticked: ReadonlySet<number>; before: boolean }
  /** An old drawing beside the one its recipe draws. */
  | { name: "compare"; block: string; missing: string[]; question: string | null; part: AskedPart | null };

/** The name a code block has here, where the others have their directive's. */
export const CODE = "code";

/** Long enough for one change to land before the next starts. */
const SHOW_MS = 620;

const UNCHANGED = "Nothing was changed.";

/** Asks about the visual block at `getPos()`, and keeps what comes back until it is kept or thrown away. */
export function useDrawingAsk({ editor, getPos, drawing, write }: { editor: Editor; getPos: () => number | undefined; drawing: DrawingSource; write: (next: DrawingSource) => void }) {
  const [phase, setPhase] = useState<AskPhase>({ name: "idle" });
  const noun = nounOfBlock(drawing);
  // The bridge is not React state, so what was just allowed is remembered here for the box to say so at once.
  const [isAllowed, setIsAllowed] = useState(false);
  const hidesSection = !isAllowed && editor.storage.bridge.assist.hidesSection;
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  // An answer is about the drawing it was asked of. Once the source is edited under it, it no longer fits.
  const asked = phase.name === "show" || phase.name === "ready" ? phase.proposal.base : null;
  useEffect(() => {
    if (asked !== null && asked !== drawing.source) setPhase({ name: "idle", note: "The block was edited, so that answer no longer fits." });
  }, [asked, drawing.source]);

  /** Runs one request; `work` gets a model that says so when it is asked to put something right. */
  const request = useCallback(
    async (now: string, work: (ask: SeeingAsk, abandoned: () => boolean, around: string, eyes: Eyes) => Promise<AskPhase>) => {
      const pos = getPos();
      const node = pos === undefined ? null : editor.state.doc.nodeAt(pos);
      if (pos === undefined || !node) return;
      running.current?.abort();
      const controller = new AbortController();
      running.current = controller;
      const { signal } = controller;
      const { assist } = editor.storage.bridge;
      const around = sectionAround(editor.state.doc, loadedRenderer(), pos);
      const say = (step: string) => {
        if (!signal.aborted) setPhase({ name: "work", now: step });
      };
      // An answer that was not announced goes back with what the check found.
      let isAnnounced = true;
      const ask: SeeingAsk = (instruction, text, pictures) => {
        if (!isAnnounced) say(`Putting right what the check of the ${noun} found`);
        isAnnounced = false;
        return assist.ask(instruction, text, around, signal, pictures);
      };
      const eyes: Eyes = {
        picture: (block) => (assist.seesPictures ? pictureOf(block) : Promise.resolve(null)),
        section: around.section,
        say: (step) => {
          isAnnounced = true;
          say(step);
        },
      };
      setPhase({ name: "work", now });
      try {
        const next = await work(ask, () => signal.aborted, `${around.before}\n${around.after}`, eyes);
        if (!signal.aborted) setPhase(next);
      } catch (error) {
        if (signal.aborted) return;
        assist.failed(error);
        setPhase({ name: "idle", note: `The AI did not answer. ${UNCHANGED}` });
      }
    },
    [editor, getPos, noun],
  );

  const askAbout = useCallback(
    (asked: DrawingSource, question: string, part: AskedPart | null) =>
      request(`Reading the ${nounOfBlock(asked)}${hidesSection ? "" : " and the text around it"}`, (ask, abandoned, around, eyes) => answered(ask, asked, question, part, around, abandoned, eyes)),
    [request, hidesSection],
  );

  /**
   * Has the boxes and arrows of a drawing that is stored another way written down, to go on with `question` once they are taken. One that
   * turns out to be something else is asked about as it is.
   */
  const toRecipe = useCallback(
    (question: string | null, part: AskedPart | null) =>
      request("Writing down its boxes and arrows", async (ask, abandoned, around, eyes) => {
        const recipe = await writeRecipe(ask, loadedRenderer(), drawing.source, abandoned);
        if (recipe.kind === "written") return { name: "compare", block: recipe.block, missing: recipe.missing, question, part };
        if (question) return answered(ask, drawing, question, part, around, abandoned, eyes);
        const why = recipe.kind === "failed" ? "Its boxes and arrows could not be written down." : `This is ${recipe.what}, not boxes and arrows.`;
        return { name: "idle", note: `${why} You can still tap a part of it and ask.` };
      }),
    [drawing, request],
  );
  const run = useCallback(
    (question: string, part: AskedPart | null) => (isPicture(drawing.name) && looksLikeBoxes(drawing.source) && !kindAsked(question, kindOf(drawing.source)) ? toRecipe(question, part) : askAbout(drawing, question, part)),
    [drawing, askAbout, toRecipe],
  );

  useEffect(() => {
    if (phase.name !== "show") return;
    const { proposal, shown } = phase;
    const more = shown < proposal.changes.length;
    const timer = window.setTimeout(() => setPhase(more ? { name: "show", proposal, shown: shown + 1 } : ready(proposal)), (shown === 0 ? SHOW_MS / 4 : SHOW_MS) * motionScale());
    return () => window.clearTimeout(timer);
  }, [phase]);

  const preview = useMemo(() => {
    if (phase.name === "show") return phase.proposal.preview(firstOf(phase.shown));
    return phase.name === "ready" ? phase.proposal.preview(phase.ticked) : null;
  }, [phase]);

  const put = (next: DrawingSource, note: string) => {
    write(next);
    setPhase({ name: "idle", note, undo: { before: drawing, after: next.source } });
  };
  /** Puts another kind of block in this one's place. One that is asked about as this is keeps the box, and its Undo. */
  const replace = (block: string, kind: string) => {
    const directive = kindById(kind)?.directive;
    if (drawing.name !== CODE && directive && isDrawing({ type: { name: "directive" }, attrs: { name: directive } })) {
      put({ name: directive, source: block }, `It is ${aNoun(kind)} now.`);
      return;
    }
    const pos = getPos();
    const node = pos === undefined ? null : editor.state.doc.nodeAt(pos);
    if (pos === undefined || !node) return;
    setPhase({ name: "idle" });
    runAction("editor.putIn", { from: pos, to: pos + node.nodeSize, markdown: block });
  };
  return {
    phase,
    preview,
    /** Whether the model gets this block and none of the text around it. */
    hidesSection,
    showSection: async () => {
      try {
        await editor.storage.bridge.assist.showSection();
        setIsAllowed(true);
        setPhase({ name: "idle", note: "It reads the section too from now on. Settings → AI turns that off again." });
      } catch (error) {
        setPhase({ name: "idle", note: failureWords(error, "That could not be saved. Try again.") });
      }
    },
    run,
    toRecipe,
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
      if (phase.name !== "ready" || !preview || preview.made === 0) return;
      const { becomes } = phase.proposal;
      if (becomes) replace(preview.block, becomes.kind);
      else put({ name: drawing.name, source: preview.block }, preview.made === 1 ? "1 change kept." : `${preview.made} changes kept.`);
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
      if (phase.question) void askAbout({ name: "flow", source: phase.block }, phase.question, samePart(phase.block, phase.part));
    },
    undo: () => {
      if (phase.name !== "idle" || phase.undo?.after !== drawing.source) return;
      write(phase.undo.before);
      setPhase({ name: "idle", note: "Undone." });
    },
  };
}

/** Asks, and says what is to be shown for the answer. */
async function answered(ask: SeeingAsk, asked: DrawingSource, question: string, part: AskedPart | null, around: string, abandoned: () => boolean, eyes: Eyes): Promise<AskPhase> {
  const answer = await askBlock(ask, loadedRenderer(), asked, question, part, abandoned, eyes);
  if (!answer.ok) return { name: "idle", note: `${unusable(answer.problems[0], answer.notAs ? `could not be used as ${aNoun(answer.notAs)}` : `does not fit this ${nounOfBlock(asked)}`)} ${UNCHANGED}` };
  const proposal: Checked = { ...answer.proposal, notSaid: numbersNotSaid(asked.name, answer.proposal, around) };
  if (proposal.changes.length === 0) return { name: "idle", say: proposal.answer };
  return motionIsReduced() || proposal.becomes ? ready(proposal) : { name: "show", proposal, shown: 0 };
}

/** The part of the new drawing that has the name of the one tapped in the old. */
function samePart(block: string, part: AskedPart | null): AskedPart | null {
  const read = part && loadedRenderer().editFlow(block);
  return read && "ok" in read ? (flowParts(read.ok.spec, read.ok.drawn.wide.edges).find(({ name }) => name === part.name) ?? null) : null;
}

/** What a block is called in a sentence. */
export const nounOfBlock = ({ name, source }: DrawingSource) => nounOf(kindOf(source) ?? name);

/** Why an answer was thrown away; how it should have been written is between the model and the check. */
const unusable = (problem: string, why: string) => (/JSON|neither words/.test(problem) ? "The AI's answer could not be read. Ask again, or in other words." : `The answer ${why}: ${problem.replace(/^`:::[\w-]+`: /, "").replace(/`/g, "").replace(/\.$/, "")}.`);
const firstOf = (count: number) => new Set(Array.from({ length: count }, (_, index) => index));
const ready = (proposal: Checked): AskPhase => ({ name: "ready", proposal, ticked: firstOf(proposal.changes.length), before: false });

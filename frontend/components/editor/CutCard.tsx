"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Node } from "@tiptap/pm/model";
import { cutBlocks, cutInstruction, parseCutAnswer, planCut, proseWords, targetWords, type CutMode, type CutProposal } from "../../lib/editor/cutToN";
import { passMaterial, type FlaggedBlock } from "../../lib/editor/flaggedPass";
import { inlineAnswer, rangeMarkdown } from "./aiTasks";
import { createRewrite, trackRange, type Rewrite, type TrackedRange } from "./extensions/aiSuggestion";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";
import { failureWords } from "../../lib/failureWords";
import { plural } from "../../lib/plural";
import ErrorNote from "../ui/ErrorNote";

const MODES: { id: CutMode; label: string; unit: string }[] = [
  { id: "percent", label: "Cut %", unit: "%" },
  { id: "words", label: "Words", unit: "words" },
  { id: "minutes", label: "Minutes", unit: "min" },
];

type Phase =
  | { phase: "plan" }
  | { phase: "asking" }
  | { phase: "proposed"; planned: Node; shown: number; saved: number; held: CutProposal[]; tooMany: boolean }
  | { phase: "failed"; message: string };

/**
 * Cut to N (board A4, N7): say how much to take out, see the budget per section first (no model), then one diff per paragraph
 * that carries the cut. A cut that would drop a number, code span or link of the keep list is held back and listed; nothing
 * leaves unless the diff is accepted.
 */
export function CutCard({ session }: { session: EditorSession }) {
  const { editor } = session;
  const [mode, setMode] = useState<CutMode>("percent");
  const [value, setValue] = useState("20");
  const [state, setState] = useState<Phase>({ phase: "plan" });
  /** Where each paragraph sent to the model is now, for the diffs shown when it answers and for the cuts held back. */
  const places = useRef(new Map<FlaggedBlock, TrackedRange>());
  /** What the sentences these diffs drop are listed under among the cuttings: the length asked for when they were proposed. */
  const cutAs = useRef("");
  const release = () => {
    for (const place of places.current.values()) place.release();
    places.current.clear();
  };
  useEffect(() => release, []);
  const doc = editor?.state.doc;
  const current = useMemo(() => (doc ? proseWords(doc) : 0), [doc]);
  const target = targetWords(mode, Number(value.replace(/,/g, "")), current);
  const plan = useMemo(() => (doc && target !== null ? planCut(doc, target) : null), [doc, target]);

  const showDiffs = (proposals: CutProposal[]): number => {
    if (!editor || proposals.length === 0) return 0;
    const rewrites: Rewrite[] = [];
    for (const { block, text } of proposals) {
      const place = places.current.get(block)?.now();
      if (!place || place.changed) continue;
      const content = inlineAnswer(session, text);
      if (typeof content !== "string") rewrites.push(createRewrite(editor.state.doc, { from: place.from, to: place.to, content, kind: "Cut", cutAs: cutAs.current }));
    }
    if (rewrites.length > 0) editor.commands.putRewrites(rewrites);
    return rewrites.length;
  };

  const run = async () => {
    if (!editor || !doc || !plan) return;
    const { blocks, tooMany } = cutBlocks(plan);
    if (blocks.length === 0) {
      setState({ phase: "failed", message: "No paragraph is long enough to carry a cut." });
      return;
    }
    setState({ phase: "asking" });
    cutAs.current = `Cut to ${plan.target.toLocaleString("en-US")}`;
    release();
    for (const block of blocks) places.current.set(block, trackRange(editor, block));
    const markdownOf = (block: (typeof blocks)[number]) => rangeMarkdown(session, doc, block);
    try {
      const answer = await session.ask(cutInstruction(), passMaterial(blocks, markdownOf), { before: "", after: "" });
      const { proposals, unreadable } = parseCutAnswer(answer, blocks, markdownOf);
      if (unreadable) throw new Error("The answer was not a list of paragraphs. Nothing was changed; try again.");
      const clean = proposals.filter((proposal) => proposal.drops.length === 0);
      const shown = showDiffs(clean);
      setState({ phase: "proposed", planned: doc, shown, saved: clean.reduce((sum, proposal) => sum + proposal.saved, 0), held: proposals.filter((proposal) => proposal.drops.length > 0), tooMany });
    } catch (error) {
      session.aiFailed(error);
      setState({ phase: "failed", message: failureWords(error, "The assistant could not answer.") });
    }
  };

  const resolveHeld = (held: CutProposal, dropAnyway: boolean) => {
    if (dropAnyway) showDiffs([held]);
    setState((now) => (now.phase === "proposed" ? { ...now, held: now.held.filter((other) => other !== held), shown: now.shown + (dropAnyway ? 1 : 0) } : now));
  };

  const mark = (color: string) => ({ "--c": color }) as CSSProperties;
  const unit = MODES.find((candidate) => candidate.id === mode)!.unit;

  return (
    <div className="ag-cardx" role="group" aria-label="Cut to a length" data-tile="cut-to-n">
      <ResultHead title="✦ Cut to a length" line={state.phase === "asking" ? "cutting" : state.phase === "proposed" ? `${plural(state.shown, "cut")} in the draft${state.held.length ? `, ${state.held.length} held back` : ""}` : state.phase === "failed" ? state.message : "choose a length"} finished={state.phase === "proposed" && state.held.length === 0}>
        <span className="cap">{current.toLocaleString("en-US")} words now</span>
      </ResultHead>
      <div className="k-seg" role="radiogroup" aria-label="Measure the cut in">
        {MODES.map((candidate) => (
          <button key={candidate.id} type="button" role="radio" aria-checked={candidate.id === mode} className={candidate.id === mode ? "on" : ""} onClick={() => setMode(candidate.id)}>
            {candidate.label}
          </button>
        ))}
      </div>
      <label className="ab-row">
        <span className="ab-k">{mode === "percent" ? "Take out" : "End at"}</span>
        <input className="k-inp" style={{ width: 90 }} value={value} onChange={(event) => setValue(event.target.value)} aria-label={`Amount in ${unit}`} {...fieldProps("number")} />
        <span className="ab-m">{unit}</span>
        {target !== null && <span className="ab-m r">→ {target.toLocaleString("en-US")} words</span>}
      </label>
      {plan ? (
        <div className="ab-list" aria-label="Budget per section">
          {plan.sections.filter((section) => section.cut > 0).map((section) => (
            <div key={section.heading}>
              <span style={{ minWidth: 0 }}>{section.heading}</span>
              <span className="ab-m r">−{section.cut}</span>
            </div>
          ))}
          {plan.reach > plan.target && <p className="ab-m">The prose here can give up to {(plan.total - plan.reach).toLocaleString("en-US")} words; code and headings stay.</p>}
        </div>
      ) : (
        <p className="sub">Enter an amount that makes the post shorter.</p>
      )}

      {state.phase === "proposed" && (
        <>
          <p className="sub" role="status">
            {state.shown > 0 ? `${plural(state.shown, "diff")} shown in the text, about ${state.saved} words out.` : "Nothing to show yet."}
            {state.tooMany ? " Run again for the next paragraphs." : ""}
          </p>
          {state.held.length > 0 && (
            <div className="ab-card w">
              <span className="ab-k w">Would drop · {state.held.reduce((sum, proposal) => sum + proposal.drops.length, 0)} of your keep list</span>
              {state.held.map((held) => (
                <div key={held.block.id} className="ab-row" style={mark("var(--warn)")}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <small className="ab-m" style={{ display: "block" }}>“{state.planned.textBetween(held.block.from, held.block.to).split(/\s+/).slice(0, 8).join(" ")}…” −{held.saved} words</small>
                    {held.drops.map((item) => <code key={item}>{item} </code>)}
                  </span>
                  <button type="button" className="ab-btn sm" onClick={() => resolveHeld(held, false)}>Keep both</button>
                  <button type="button" className="ab-btn sm ghost" onClick={() => resolveHeld(held, true)}>Drop anyway</button>
                </div>
              ))}
              <p className="ab-m">Numbers, identifiers, links and code start on a keep list. Nothing leaves unless you accept.</p>
            </div>
          )}
        </>
      )}
      {state.phase === "asking" && <Working label="Choosing what to cut" />}
      {state.phase === "failed" && <ErrorNote>{state.message}</ErrorNote>}
      <div className="k-ai-acts">
        <button type="button" className="go" disabled={!plan || state.phase === "asking" || !session.aiModel} onClick={() => void run()}>
          {state.phase === "asking" ? "Cutting…" : state.phase === "proposed" ? "Run again" : "Propose cuts"}
        </button>
      </div>
    </div>
  );
}

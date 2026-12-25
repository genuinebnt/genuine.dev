"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import type { AskedPart } from "../../../lib/editor/askBlock";
import type { Comparison } from "../../../lib/editor/clearer";
import { QUESTION_LIMIT } from "../../../lib/editor/askFlow";
import { quoted } from "../../../lib/editor/madeUp";
import type { Suggestion } from "../../../lib/editor/askKinds";
import { Checkbox } from "../../ui/Checkbox";
import { InlineMarkdown } from "../Rendered";
import type { useDrawingAsk } from "./useDrawingAsk";
import LineIcon from "@/components/ui/LineIcon";

/** A press on the box leaves the block selected, or the browser would put the cursor in code beside it and close the box; a field still takes the focus. */
const keepSelection = (event: MouseEvent) => {
  if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
};

const toneOf = (part: AskedPart) => ({ "--c": `var(--${"tone" in part ? part.tone : "vio"})` }) as CSSProperties;

/**
 * The ask box under a drawing, a chart, a struct or another visual block (board AskDrawing.html): what is asked, how far it is, and the
 * changes to keep, each with its tick.
 */
export function DrawingAskBox({ ask, noun, prompt, suggestions, recipe, parts, part, source, onPick, onTool, onClose }: {
  ask: ReturnType<typeof useDrawingAsk>;
  /** What the block is called in a sentence. */
  noun: string;
  /** What the empty field says before a part is picked. */
  prompt: string;
  suggestions: Suggestion[];
  /** The offer to write its boxes and arrows down, for a drawing that is stored another way. */
  recipe: { label: string; why: string; explain: string } | null;
  parts: readonly AskedPart[];
  part: AskedPart | null;
  source: string;
  onPick: (id: string | null) => void;
  /** Answers a suggestion that one of the editor's own tools does. */
  onTool?: (tool: NonNullable<Suggestion["tool"]>) => void;
  onClose: () => void;
}) {
  const { phase, preview } = ask;
  const [question, setQuestion] = useState("");
  const box = useRef<HTMLDivElement>(null);

  // A step that replaces the button just pressed would drop the focus to the page; the box takes it instead.
  useEffect(() => {
    const active = document.activeElement;
    if (phase.name !== "show" && (active === null || active === document.body)) box.current?.focus({ preventScroll: true });
  }, [phase.name]);
  // The drawing is what changes, so it stays in view; the box gets what is left, with its buttons held at the screen's edge.
  const shown = phase.name === "show" ? phase.shown : 0;
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
    const block = box.current?.previousElementSibling;
    // Code can be taller than the screen, so it is what was added that is brought into view.
    (block?.querySelector("[data-line].add") ?? block)?.scrollIntoView({ block: "nearest" });
  }, [phase.name, shown]);

  const send = (words: string, about: AskedPart | null) => {
    if (!words.trim()) return;
    setQuestion("");
    void ask.run(words.trim(), about);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    if (phase.name === "work") ask.stop();
    else if (phase.name === "idle") onClose();
  };

  return (
    <div ref={box} className="fa-box" contentEditable={false} role="group" aria-label={`Ask about this ${noun}`} tabIndex={-1} onMouseDown={keepSelection} onKeyDown={onKeyDown}>
      {(phase.name === "work" || phase.name === "show") && (
        <>
          <div className="fa-now" role="status">
            <i aria-hidden="true" />
            <span>{phase.name === "work" ? phase.now : (phase.proposal.changes[phase.shown - 1]?.words ?? "Making the changes")}</span>
          </div>
          {phase.name === "work" && (
            <div className="k-ai-acts">
              <button type="button" onClick={ask.stop}>
                Stop
              </button>
            </div>
          )}
        </>
      )}
      {phase.name === "ready" && (
        <>
          <div className="fa-asked">
            {phase.proposal.part && (
              <span className="fa-tok" style={toneOf(phase.proposal.part)}>
                {phase.proposal.part.name}
              </span>
            )}
            <b>{phase.proposal.question}</b>
          </div>
          {phase.proposal.answer && (
            <p className="fa-say">
              <InlineMarkdown markdown={phase.proposal.answer} />
            </p>
          )}
          {phase.proposal.becomes ? (
            <Lacks words={phase.proposal.becomes.missing} strange={phase.proposal.notSaid[0]} />
          ) : (
            <div className="fa-ticks">
              {phase.proposal.changes.map((change, index) => {
                const held = preview?.held.has(index) ?? false;
                const notSaid = phase.proposal.notSaid[index];
                return (
                  <Checkbox key={index} checked={phase.ticked.has(index) && !held} disabled={held || phase.before} onChange={(on) => ask.tick(index, on)}>
                    <span>
                      {change.words}
                      {held && <small>needs one that is not ticked</small>}
                      {notSaid.length > 0 && <small className="warn">{quoted(notSaid)} {notSaid.length > 1 ? "are" : "is"} not in the text around it. Check it.</small>}
                    </span>
                  </Checkbox>
                );
              })}
            </div>
          )}
          {phase.proposal.compared && <Compared {...phase.proposal.compared} />}
          <p className="fa-note" role="status">
            {phase.proposal.becomes ? `Keeping it puts it in the place of your ${noun}.` : preview ? `Untick what you don't want. The rest of the ${noun} stays as it is.` : "What is left cannot be drawn. Tick one of them again."}
          </p>
          <div className="k-ai-acts">
            <button type="button" className="go" disabled={!preview || preview.made === 0 || phase.before} onClick={ask.keep}>
              {keepLabel(preview?.made ?? 0, phase.proposal.changes.length)}
            </button>
            <button type="button" aria-pressed={phase.before} onClick={ask.peek}>
              Before
            </button>
            <button type="button" onClick={ask.discard}>
              Discard
            </button>
          </div>
        </>
      )}
      {phase.name === "compare" && (
        <>
          <p className="fa-say">{recipe?.explain}</p>
          <Lacks words={phase.missing} />
          <div className="k-ai-acts">
            <button type="button" className="go" onClick={ask.useNew}>
              {phase.question ? "Use the new one and go on" : "Use the new one"}
            </button>
            <button type="button" onClick={ask.discard}>
              Keep the old one
            </button>
          </div>
        </>
      )}
      {phase.name === "idle" && (
        <>
          {phase.say && (
            <p className="fa-say" role="status">
              <InlineMarkdown markdown={phase.say} />
            </p>
          )}
          {phase.note && (
            <div className="fa-kept" role="status">
              <span>{phase.note}</span>
              {phase.undo?.after === source && (
                <button type="button" className="k-btn xs ghost" onClick={ask.undo}>
                  Undo
                </button>
              )}
            </div>
          )}
          {ask.hidesSection && (
            <div className="fa-kept">
              <span>It sees only this {noun}, not the text around it, so it can only guess what is missing.</span>
              <button type="button" className="k-btn xs ghost" onClick={() => void ask.showSection()}>
                Let it read this section
              </button>
            </div>
          )}
          <form
            className="fa-in"
            onSubmit={(event) => {
              event.preventDefault();
              send(question, part);
            }}
          >
            {part && (
              <button type="button" className="fa-tok" style={toneOf(part)} aria-label={`Stop asking about ${part.name}`} onClick={() => onPick(null)}>
                <span>{part.name}</span> ×
              </button>
            )}
            <input {...fieldProps("chat")}
              value={question}
              maxLength={QUESTION_LIMIT}
              aria-label={part ? `Ask about ${part.name}` : `Ask about this ${noun}`}
              placeholder={part ? "What should change?" : prompt}
              onChange={(event) => setQuestion(event.target.value)}
            />
            <button type="submit" className="go" aria-label="Send" disabled={!question.trim()}>
              <LineIcon name="up" />
            </button>
          </form>
          <div className="fa-sugs" data-cloud="">
            {suggestions.map((found) => (
              <button
                key={found.ask}
                type="button"
                className="fa-sug"
                onClick={() => {
                  if (found.tool) return onTool?.(found.tool);
                  onPick(found.part);
                  send(found.ask, parts.find((candidate) => candidate.id === found.part) ?? null);
                }}
              >
                {found.ask}
                {found.why && <small>{found.why}</small>}
              </button>
            ))}
            {recipe && !part && (
              <button type="button" className="fa-sug" onClick={() => void ask.toRecipe(null, null)}>
                {recipe.label}
                <small>{recipe.why}</small>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** What of the old block is not in the new one, and the numbers in it that nothing around it says. */
function Lacks({ words, strange = [] }: { words: string[]; strange?: string[] }) {
  return (
    <>
      {words.length > 0 && <p className="fa-note warn">Not in the new one: {quoted(words)}.</p>}
      {strange.length > 0 && <p className="fa-note warn">{quoted(strange)} {strange.length > 1 ? "are" : "is"} not in the text around it. Check it.</p>}
    </>
  );
}

const BESIDE_YOURS = { better: "Compared with yours:", same: "About as clear as yours.", worse: "Yours may be the clearer one:" };

const MOST_LISTED = 2;
const listed = (points: string[]) =>
  `${points.slice(0, MOST_LISTED).map((point) => `“${point.replace(/\.$/, "")}”`).join(" and ")}${points.length > MOST_LISTED ? `, and ${points.length - MOST_LISTED} more` : ""}`;

/** What a reader who saw both versions said. */
function Compared({ verdict, why, wrong, gained, missing }: Comparison) {
  return (
    <>
      <p className="fa-note">{verdict === "better" && gained.length > 0 ? `Compared with yours, it now also shows ${listed(gained)}.` : `${BESIDE_YOURS[verdict]} ${why}`}</p>
      {missing.length > 0 && <p className="fa-note">Still only in the text: {listed(missing)}.</p>}
      {wrong.length > 0 && <p className="fa-note warn">Check this before you keep it: {wrong.join(" ")}</p>}
    </>
  );
}

function keepLabel(made: number, all: number): string {
  if (made < all) return `Keep ${made} of ${all}`;
  return all > 1 ? `Keep all ${all}` : "Keep it";
}

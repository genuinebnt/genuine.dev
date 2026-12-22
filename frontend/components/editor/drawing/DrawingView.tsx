"use client";

import { NodeViewWrapper, useEditorState, type NodeViewProps } from "@tiptap/react";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { useCallback, useMemo, useState } from "react";
import type { AskedPart } from "../../../lib/editor/askBlock";
import { flowParts, flowSuggestions } from "../../../lib/editor/askFlow";
import { askNoun, askPrompt, isAskedByLine, lineSuggestions, tappableParts, type Suggestion } from "../../../lib/editor/askKinds";
import type { LinePart } from "../../../lib/editor/askLines";
import { isFlowchart } from "../../../lib/editor/drawingRecipe";
import { drawingDrift } from "../../../lib/editor/drawingDrift";
import { describeBlock } from "../../../lib/editor/blocks";
import { loadedRenderer } from "../../../lib/editor/renderWasm";
import { drawingAskAt } from "../extensions/drawingAsk";
import { openSourceAt } from "../extensions/sourceView";
import { cardsOf, CardWords } from "../CardWords";
import { Rendered } from "../Rendered";
import { SourceBox } from "../SourceBox";
import { DrawingAskBox } from "./DrawingAskBox";
import { FlowFigure } from "./FlowFigure";
import { LinesFigure } from "./LinesFigure";
import { useDrawingAsk, type DrawingSource } from "./useDrawingAsk";

/**
 * A visual block shown as the site draws it, with its ask box under it: a `:::flow`, a `:::diagram` stored as a picture, or one written as
 * lines (a chart, a struct, sliders, Mermaid…). Tapping a part asks about it, and a proposal is drawn in place until it is kept or thrown away.
 * A timeline and a table are words, so a tap types in them; their ask box opens from the bar or the ✦ on an entry, and while it is open a
 * tap points at a part, as in the others.
 */
export function DrawingView({ node, selected, updateAttributes, editor, getPos }: NodeViewProps) {
  const drawing: DrawingSource = useMemo(() => ({ name: String(node.attrs.name ?? ""), source: String(node.attrs.source ?? "") }), [node.attrs.name, node.attrs.source]);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const pos = getPos();
      const asking = drawingAskAt(e.state);
      const open = asking !== null && asking.pos === pos;
      const around = pos === undefined ? "" : runningTextAround(e.state.doc, pos);
      return { around, sourceOpen: openSourceAt(e.state) === pos, open, part: open ? asking.part : null };
    },
  });
  const ask = useDrawingAsk({ editor, getPos, drawing, write: updateAttributes });
  const { phase, preview } = ask;
  const proposed = preview && !(phase.name === "ready" && phase.before) ? preview : null;
  const shown = proposed?.block ?? drawing.source;
  const noun = askNoun(drawing.name);
  const byLine = isAskedByLine(drawing.name);

  const flow = useMemo(() => {
    if (drawing.name !== "flow") return null;
    const read = loadedRenderer().editFlow(shown);
    return "ok" in read ? { spec: read.ok.spec, parts: flowParts(read.ok.spec, read.ok.drawn.wide.edges) } : null;
  }, [drawing.name, shown]);
  // The parts of a block written as lines are known once it is drawn; `null` when it cannot be.
  const [drawn, setDrawn] = useState<LinePart[] | null>(NOTHING);
  const parts: readonly AskedPart[] = flow?.parts ?? drawn ?? NOTHING;
  const part = parts.find((candidate) => candidate.id === state.part) ?? null;
  const suggestions = useMemo((): Suggestion[] => {
    if (flow) return flowSuggestions(flow.spec, flow.parts, state.part);
    return byLine ? lineSuggestions(drawing.name, drawing.source, state.around, part && "line" in part ? part : null) : NOTHING;
  }, [flow, byLine, drawing, state.around, state.part, part]);

  const cards = useMemo(() => (byLine ? cardsOf(drawing.name, drawing.source) : null), [byLine, drawing]);
  const drift = useMemo(() => (flow ? drawingDrift(flow.spec, state.around) : null), [flow, state.around]);

  const pick = useCallback(
    (id: string | null) => {
      const pos = getPos();
      if (pos !== undefined) editor.commands.askDrawing(pos, id);
    },
    [editor, getPos],
  );
  const tap = (id: string, focus: boolean) => {
    if (phase.name !== "idle" || editor.storage.bridge.assist.unavailable !== null) return;
    pick(state.open && state.part === id ? null : id);
    if (focus) requestAnimationFrame(() => editor.view.dom.querySelector<HTMLInputElement>(".fa-in input")?.focus({ preventScroll: true }));
  };
  const canAsk = editor.storage.bridge.assist.unavailable === null;
  const askAbout = (card: HTMLElement) => {
    const asked = tappableParts(drawing.name, card.closest(".nv-render") ?? card, drawing.source).find(({ elements }) => card.contains(elements[0]));
    if (asked) tap(asked.id, matchMedia("(pointer: fine)").matches);
  };
  const close = () => {
    editor.commands.closeDrawingAsk();
    editor.view.focus();
  };
  /** The box stays open for what it says next, wherever the cursor went while the AI was working. */
  const settle = (act: () => void) => () => {
    act();
    pick(null);
  };
  const fresh = proposed?.fresh ?? NOTHING_NEW;

  return (
    <NodeViewWrapper className="nv-dir nv-drawing">
      <div contentEditable={false}>
        <div className="fa-drawing" data-drag-handle="">
          {phase.name === "compare" ? (
            <div className="fa-pair">
              {[["Now", drawing.source], ["New", phase.block]].map(([label, markdown]) => (
                <div key={label}>
                  <span className="k-cap">{label}</span>
                  <Rendered markdown={markdown} />
                </div>
              ))}
            </div>
          ) : flow ? (
            <FlowFigure markdown={shown} parts={flow.parts} picked={state.part} fresh={fresh} onPick={tap} />
          ) : cards && !state.open && phase.name === "idle" ? (
            <CardWords cards={cards} selected={selected} editor={editor} getPos={getPos} onChange={(source) => updateAttributes({ source })} onAsk={canAsk ? askAbout : undefined} />
          ) : byLine ? (
            <LinesFigure directive={drawing.name} markdown={shown} picked={state.part} fresh={fresh} onDrawn={setDrawn} onPick={tap} />
          ) : (
            <Rendered markdown={drawing.source} />
          )}
        </div>
        {drift && phase.name === "idle" && (
          <div className="fa-drift" role="status">
            <p>
              The text says {drift.text}. The drawing still says {drift.drawing}.
            </p>
            <button
              type="button"
              className="k-btn"
              onClick={() => {
                ask.apply(drift.edits, `The drawing now says ${drift.text} too.`);
                pick(null);
              }}
            >
              Update the drawing
            </button>
          </div>
        )}
        {(state.open || phase.name !== "idle") && (
          <DrawingAskBox
            ask={{ ...ask, preview: drawn ? preview : null, keep: settle(ask.keep), useNew: settle(ask.useNew), discard: settle(ask.discard), stop: settle(ask.stop) }}
            noun={noun}
            prompt={byLine ? askPrompt(drawing.name) : flow ? "Tap a box, or ask" : "Ask, or say what to change"}
            suggestions={suggestions}
            recipe={recipeOffer(drawing)}
            parts={parts}
            part={part}
            source={drawing.source}
            onPick={pick}
            onClose={close}
            onWhole={(question) => {
              const pos = getPos();
              ask.discard();
              if (pos !== undefined) editor.storage.bridge.rewriteBlock(pos, `${question}. Change only this block.`);
            }}
          />
        )}
        {state.sourceOpen && (
          <SourceBox
            source={drawing.source}
            label={`${describeBlock(node).name} source`}
            onChange={(source) => updateAttributes({ source })}
            onDone={() => {
              editor.commands.closeSource();
              editor.view.focus();
            }}
            editor={editor}
            getPos={getPos}
          />
        )}
      </div>
    </NodeViewWrapper>
  );
}

const NOTHING: never[] = [];
const NOTHING_NEW: ReadonlySet<never> = new Set();

/** What is offered for a drawing that could be stored as its boxes and arrows, and is not. */
function recipeOffer({ name, source }: DrawingSource) {
  if (name === "diagram")
    return {
      label: "Make each box tappable",
      why: "Writes down its boxes and arrows, and shows both versions",
      explain: "To change single boxes, a drawing needs its list of boxes and arrows. This one had none, so I wrote it down and drew it again.",
    };
  if (name === "mermaid" && isFlowchart(source))
    return {
      label: "Turn it into a drawing I can animate",
      why: "Same boxes and arrows, and you compare both first",
      explain: "Here it is as a list of boxes and arrows. Drawn this way it can play step by step, link to your words, and get its own layout on a phone.",
    };
  return null;
}

/** How many blocks on either side are about the drawing, when no heading comes first. */
const NEARBY = 6;
const RUNNING = new Set(["paragraph", "bulletList", "orderedList", "blockquote"]);

/** The running text on either side of the block at `pos`, one block to a line, up to the next heading. */
function runningTextAround(doc: ProseNode, pos: number): string {
  const at = doc.resolve(pos);
  const index = at.index(0);
  const side = (step: 1 | -1) => {
    const found: string[] = [];
    for (let n = 1; n <= NEARBY; n += 1) {
      const block = doc.maybeChild(index + n * step);
      if (!block || block.type.name === "heading") break;
      if (RUNNING.has(block.type.name)) found.push(block.textBetween(0, block.content.size, "\n"));
    }
    return found;
  };
  return [...side(-1).reverse(), ...side(1)].join("\n");
}

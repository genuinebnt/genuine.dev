"use client";

import { NodeViewWrapper, useEditorState, type NodeViewProps } from "@tiptap/react";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { useMemo, useState } from "react";
import type { AskedPart } from "../../../lib/editor/askBlock";
import { flowParts, flowSuggestions } from "../../../lib/editor/askFlow";
import { askPrompt, isPicture, lineSuggestions, tappableParts, type Suggestion } from "../../../lib/editor/askKinds";
import { looksLikeBoxes } from "../../../lib/editor/askSvg";
import type { NumberedPart } from "../../../lib/editor/askChanges";
import { isFlowchart } from "../../../lib/editor/drawingRecipe";
import { drawingDrift } from "../../../lib/editor/drawingDrift";
import { describeBlock } from "../../../lib/editor/blocks";
import { loadedRenderer } from "../../../lib/editor/renderWasm";
import { drawingAskAt } from "../extensions/drawingAsk";
import { openSourceAt } from "../extensions/sourceView";
import { cardsOf, CardWords } from "../CardWords";
import { Rendered } from "../Rendered";
import { SourceBox } from "../SourceBox";
import { useSetAttributes } from "../useSetAttributes";
import { DrawingAskBox } from "./DrawingAskBox";
import { FlowFigure } from "./FlowFigure";
import { LinesFigure } from "./LinesFigure";
import { useAskPlace } from "./useAskPlace";
import { nounOfBlock, useDrawingAsk, type DrawingSource } from "./useDrawingAsk";

/**
 * A visual block shown as the site draws it, with its ask box under it: a `:::flow`, a `:::diagram` stored as a picture, or one written as
 * lines (a chart, a struct, sliders, Mermaid…). Tapping a part asks about it, and a proposal is drawn in place until it is kept or thrown away.
 * A timeline and a table are words, so a tap types in them; their ask box opens from the bar or the ✦ on an entry, and while it is open a
 * tap points at a part, as in the others.
 */
export function DrawingView({ node, selected, editor, getPos }: NodeViewProps) {
  const setAttributes = useSetAttributes(getPos);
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
  const ask = useDrawingAsk({ editor, getPos, drawing, write: setAttributes });
  const { phase, preview } = ask;
  const proposed = preview && !(phase.name === "ready" && phase.before) ? preview : null;
  /** The answer is another kind of block, which is drawn as what it is. */
  const becomes = phase.name === "ready" ? phase.proposal.becomes : undefined;
  const turned = becomes && proposed ? proposed.block : null;
  const shown = (turned ? null : proposed?.block) ?? drawing.source;
  const noun = nounOfBlock(drawing);

  const flow = useMemo(() => {
    if (drawing.name !== "flow") return null;
    const read = loadedRenderer().editFlow(shown);
    return "ok" in read ? { spec: read.ok.spec, parts: flowParts(read.ok.spec, read.ok.drawn.wide.edges) } : null;
  }, [drawing.name, shown]);
  // The parts of a block written as lines are known once it is drawn; `null` when it cannot be.
  const [drawn, setDrawn] = useState<NumberedPart[] | null>(NOTHING);
  const parts: readonly AskedPart[] = flow?.parts ?? drawn ?? NOTHING;
  const part = parts.find((candidate) => candidate.id === state.part) ?? null;
  const suggestions = useMemo((): Suggestion[] => {
    if (flow) return flowSuggestions(flow.spec, flow.parts, state.part);
    return drawing.name === "flow" ? NOTHING : lineSuggestions(drawing.name, drawing.source, state.around, part && "line" in part ? part : null);
  }, [flow, drawing, state.around, state.part, part]);

  const cards = useMemo(() => cardsOf(drawing.name, drawing.source), [drawing]);
  const drift = useMemo(() => (flow ? drawingDrift(flow.spec, state.around) : null), [flow, state.around]);

  const { pick, tap, close, settled } = useAskPlace(editor, getPos, { ask, open: state.open, part: state.part });
  const canAsk = editor.storage.bridge.assist.unavailable === null;
  const askAbout = (card: HTMLElement) => {
    const asked = tappableParts(drawing.name, card.closest(".nv-render") ?? card, drawing.source).find(({ elements }) => card.contains(elements[0]));
    if (asked) tap(asked.id, matchMedia("(pointer: fine)").matches);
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
                  <Rendered markdown={markdown} interactive={drawing.name === "toy"} />
                </div>
              ))}
            </div>
          ) : turned ? (
            <Rendered markdown={turned} interactive proposed />
          ) : flow ? (
            <FlowFigure markdown={shown} parts={flow.parts} picked={state.part} fresh={fresh} onPick={tap} />
          ) : cards && !state.open && phase.name === "idle" ? (
            <CardWords cards={cards} selected={selected} editor={editor} getPos={getPos} onChange={(source) => setAttributes({ source })} onAsk={canAsk ? askAbout : undefined} />
          ) : drawing.name !== "flow" ? (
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
            ask={drawn || becomes ? settled : { ...settled, preview: null }}
            noun={noun}
            prompt={drawing.name === "flow" ? "Tap a box, or ask" : askPrompt(drawing.name)}
            suggestions={suggestions}
            recipe={recipeOffer(drawing)}
            parts={parts}
            part={part}
            source={drawing.source}
            onPick={pick}
            onClose={close}
          />
        )}
        {state.sourceOpen && (
          <SourceBox
            source={drawing.source}
            label={`${describeBlock(node).name} source`}
            onChange={(source) => setAttributes({ source })}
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
  if (isPicture(name) && looksLikeBoxes(source))
    return {
      label: "Make each box tappable",
      why: "Writes down its boxes and arrows, and shows both versions",
      explain: "To change single boxes, a drawing needs its list of boxes and arrows. This one had none, so I wrote it down and drew it again.",
    };
  if (name === "mermaid" && isFlowchart(source))
    return {
      label: "Turn it into boxes and arrows",
      why: "To animate it, and you compare both first",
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

"use client";

import { NodeViewWrapper, useEditorState, type NodeViewProps } from "@tiptap/react";
import { useCallback, useMemo } from "react";
import { flowParts } from "../../../lib/editor/askFlow";
import { describeBlock } from "../../../lib/editor/blocks";
import { loadedRenderer } from "../../../lib/editor/renderWasm";
import { drawingAskAt } from "../extensions/drawingAsk";
import { openSourceAt } from "../extensions/sourceView";
import { Rendered } from "../Rendered";
import { SourceBox } from "../SourceBox";
import { DrawingAskBox } from "./DrawingAskBox";
import { FlowFigure } from "./FlowFigure";
import { useDrawingAsk, type DrawingSource } from "./useDrawingAsk";

/**
 * A `:::flow`, or a `:::diagram` stored as a picture: shown as the site draws it, with its ask box under it. Tapping a box or an arrow
 * asks about that part, and a proposal is drawn in place until it is kept or thrown away.
 */
export function DrawingView({ node, updateAttributes, editor, getPos }: NodeViewProps) {
  const drawing: DrawingSource = useMemo(() => ({ name: String(node.attrs.name ?? ""), source: String(node.attrs.source ?? "") }), [node.attrs.name, node.attrs.source]);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const pos = getPos();
      const asking = drawingAskAt(e.state);
      const open = asking !== null && asking.pos === pos;
      return { sourceOpen: openSourceAt(e.state) === pos, open, part: open ? asking.part : null };
    },
  });
  const ask = useDrawingAsk({ editor, getPos, drawing, write: updateAttributes });
  const { phase, preview } = ask;
  const proposed = preview && !(phase.name === "ready" && phase.before) ? preview : null;
  const shown = proposed?.edited.block ?? drawing.source;

  const flow = useMemo(() => {
    if (drawing.name !== "flow") return null;
    const read = loadedRenderer().editFlow(shown);
    return "ok" in read ? { spec: read.ok.spec, parts: flowParts(read.ok.spec, read.ok.drawn.wide.edges) } : null;
  }, [drawing.name, shown]);
  const part = flow?.parts.find((candidate) => candidate.id === state.part) ?? null;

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
  const close = () => {
    editor.commands.closeDrawingAsk();
    editor.view.focus();
  };
  /** The box stays open for what it says next, wherever the cursor went while the AI was working. */
  const settle = (act: () => void) => () => {
    act();
    pick(null);
  };
  const fresh = proposed?.fresh ?? NOTHING;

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
          ) : (
            <Rendered markdown={drawing.source} />
          )}
        </div>
        {(state.open || phase.name !== "idle") && (
          <DrawingAskBox
            ask={{ ...ask, keep: settle(ask.keep), useNew: settle(ask.useNew), discard: settle(ask.discard), stop: settle(ask.stop) }}
            flow={flow?.spec ?? null}
            parts={flow?.parts ?? NOTHING}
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

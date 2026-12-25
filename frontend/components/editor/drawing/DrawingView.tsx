"use client";

import { NodeViewWrapper, useEditorState, type NodeViewProps } from "@tiptap/react";
import { useMemo, useState } from "react";
import type { NumberedPart } from "../../../lib/editor/askChanges";
import { flowParts } from "../../../lib/editor/askFlow";
import { tappableParts } from "../../../lib/editor/askKinds";
import { describeBlock } from "../../../lib/editor/blocks";
import { drawingDrift } from "../../../lib/editor/drawingDrift";
import { loadedRenderer } from "../../../lib/editor/renderWasm";
import { runningTextAround } from "../../../lib/editor/runningTextAround";
import { cardsOf, CardWords } from "../CardWords";
import { openSourceAt } from "../extensions/sourceView";
import { Rendered } from "../Rendered";
import { SourceBox } from "../SourceBox";
import { isMouse } from "../talk/focusField";
import { useAskPart } from "../talk/useAskPart";
import { useSetAttributes } from "../useSetAttributes";
import { FlowFigure } from "./FlowFigure";
import { LinesFigure } from "./LinesFigure";

/**
 * A visual block shown as the site draws it: a `:::flow`, a `:::diagram` stored as a picture, or one written as lines (a chart, a struct,
 * sliders, Mermaid…). Tapping a part asks about it in the box under the block. A timeline and a table are words, so a tap types in them;
 * their box opens from the bar or the ✦ on an entry, and while it is open a tap points at a part, as in the others.
 */
export function DrawingView({ node, selected, editor, getPos }: NodeViewProps) {
  const setAttributes = useSetAttributes(getPos);
  const name = String(node.attrs.name ?? "");
  const source = String(node.attrs.source ?? "");
  const { around, sourceOpen } = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const pos = getPos();
      return { around: pos === undefined ? "" : runningTextAround(e.state.doc, pos), sourceOpen: pos !== undefined && openSourceAt(e.state) === pos };
    },
  });
  const { open, part, tap } = useAskPart(editor, getPos);
  const flow = useMemo(() => {
    if (name !== "flow") return null;
    const read = loadedRenderer().editFlow(source);
    return "ok" in read ? { spec: read.ok.spec, parts: flowParts(read.ok.spec, read.ok.drawn.wide.edges) } : null;
  }, [name, source]);
  // The parts of a block written as lines are known once it is drawn; `null` when it cannot be.
  const [drawn, setDrawn] = useState<NumberedPart[] | null>(null);
  const cards = useMemo(() => cardsOf(name, source), [name, source]);
  const outdated = useMemo(() => {
    const drift = flow && drawingDrift(flow.spec, around);
    const made = drift && loadedRenderer().editFlow(source, drift.edits);
    return made && "ok" in made && made.ok.outcomes.every((outcome) => !("refused" in outcome)) ? { ...drift, block: made.ok.block } : null;
  }, [flow, around, source]);

  const canAsk = editor.storage.bridge.assist.unavailable === null;
  const askAbout = (card: HTMLElement) => {
    const asked = tappableParts(name, card.closest(".nv-render") ?? card, source).find(({ elements }) => card.contains(elements[0]));
    if (asked) tap(asked, isMouse());
  };
  const pickFrom = (parts: readonly Parameters<typeof tap>[0][]) => (id: string, focus: boolean) => {
    const picked = parts.find((one) => one.id === id);
    if (picked) tap(picked, focus);
  };

  return (
    <NodeViewWrapper className="nv-dir nv-drawing">
      <div contentEditable={false}>
        <div className="fa-drawing" data-drag-handle="">
          {flow ? (
            <FlowFigure markdown={source} parts={flow.parts} picked={part} fresh={NOTHING_NEW} onPick={pickFrom(flow.parts)} />
          ) : cards && !open ? (
            <CardWords cards={cards} selected={selected} editor={editor} getPos={getPos} onChange={(next) => setAttributes({ source: next })} onAsk={canAsk ? askAbout : undefined} />
          ) : name !== "flow" ? (
            <LinesFigure directive={name} markdown={source} picked={part} fresh={NOTHING_NEW} onDrawn={setDrawn} onPick={pickFrom(drawn ?? [])} />
          ) : (
            <Rendered markdown={source} />
          )}
        </div>
        {outdated && (
          <div className="fa-drift" role="status">
            <p>
              The text says {outdated.text}. The drawing still says {outdated.drawing}.
            </p>
            <button type="button" className="k-btn" onClick={() => setAttributes({ source: outdated.block })}>
              Update the drawing
            </button>
          </div>
        )}
        {sourceOpen && (
          <SourceBox
            source={source}
            label={`${describeBlock(node).name} source`}
            onChange={(next) => setAttributes({ source: next })}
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

const NOTHING_NEW: ReadonlySet<never> = new Set();

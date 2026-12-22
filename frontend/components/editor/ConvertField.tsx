"use client";

import { useState } from "react";
import type { Node } from "@tiptap/pm/model";
import { CONVERSION_MATRIX, SHAPE_LABEL, conversionInstruction, convertShapeOnly, meaningDelta, shapeOf, type Conversion, type MeaningDelta, type Shape } from "../../lib/editor/convert";
import { Rendered } from "./Rendered";
import type { EditorSession } from "./useEditorSession";

type Proposal = { to: Shape; markdown: string; note: string; delta: MeaningDelta };

/** The glyph a shape shows in the menu (board "Turn into"). */
const SHAPE_ICON: Record<string, string> = { matrix: "▦", stack: "▥", grid: "◫", "icon-cards": "★", numbers: "1.", bullets: "•", cards: "▤", timeline: "◷", signals: "◈", "meta-pills": "◖", callout: "❡", details: "▸", quote: "”", prose: "¶", code: "</>", "code-project": "▤" };

/** The Markdown of one top-level block: a directive's own source, or what the codec writes for a list. */
export function blockSource(session: EditorSession, node: Node): string {
  const { editor, renderer } = session;
  if (!editor) return "";
  if (node.type.name === "directive" || node.type.name === "rawBlock") return String(node.attrs.source ?? "").trim();
  return renderer.serialize(editor.schema.topNodeType.create(null, [node])).trim();
}

/** The shape a block converts from, or `null` when it has no conversions (nothing to offer). */
export function convertibleFrom(session: EditorSession, node: Node): Shape | null {
  const source = blockSource(session, node);
  const from = shapeOf(source) ?? (node.type.name === "paragraph" && source ? "prose" : null);
  return from && (CONVERSION_MATRIX[from]?.length ?? 0) > 0 ? from : null;
}

/**
 * "Turn into" for a list or a list-like directive (board "Editor assistant tools", "convert and make it
 * visual"): exact conversions need no model and show what they change before they are applied; the ones
 * that must choose wording go to the composer, whose card checks the answer.
 */
export function ConvertField({ session, pos, node }: { session: EditorSession; pos: number; node: Node }) {
  const { editor, renderer, composer, aiModel } = session;
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const source = blockSource(session, node);
  const from = shapeOf(source) ?? (node.type.name === "paragraph" && source ? "prose" : null);
  if (!editor || !from) return null;

  const conversions = CONVERSION_MATRIX[from] ?? [];
  const exact = conversions.filter((conversion) => conversion.route === "shape");
  const modelWritten = conversions.filter((conversion) => conversion.route === "model");
  const possible = (conversion: Conversion) => convertShapeOnly(source, conversion.to) !== null;

  const propose = (conversion: Conversion) => {
    const markdown = convertShapeOnly(source, conversion.to);
    if (markdown) setProposal({ to: conversion.to, markdown, note: conversion.note, delta: meaningDelta(source, markdown) });
  };
  const apply = (markdown: string) => {
    editor.chain().focus().insertContentAt({ from: pos, to: pos + node.nodeSize }, renderer.parse(markdown).content ?? []).run();
    setProposal(null);
  };
  const ask = (conversion: Conversion) => void composer.run(conversionInstruction(from, conversion.to), { mode: "replace", from: pos, to: pos + node.nodeSize }, { keepsWords: true, block: conversion.to });

  if (proposal) {
    const clean = proposal.delta.dropped.length === 0;
    return (
      <div className="ag-cardx" role="group" aria-label="Conversion preview">
        <div className="ph">
          <span>
            ✦ {SHAPE_LABEL[from]} → {SHAPE_LABEL[proposal.to]}
          </span>
          <span className="sp" />
          <span className="tp" style={{ "--c": clean ? "var(--grn)" : "var(--warn)" } as React.CSSProperties}>
            {clean ? "same words" : `${proposal.delta.dropped.length} dropped`}
          </span>
        </div>
        <p className="sub">Exact conversion · no model</p>
        <div className="pv">
          <Rendered proposed markdown={proposal.markdown} />
        </div>
        <div className="ed-md">
          <b>Changes</b>
          <span>{[proposal.note, proposal.delta.added.length ? `adds ${proposal.delta.added.map((word) => `“${word}”`).join(", ")}` : ""].filter(Boolean).join("; ") || "nothing"}</span>
          <b>Dropped</b>
          <span>{proposal.delta.dropped.length ? proposal.delta.dropped.map((statement) => `“${statement}”`).join(", ") : "nothing"}</span>
        </div>
        <div className="k-ai-acts">
          {/* The row that was pressed is gone, so the focus moves to the answer's first action. */}
          <button type="button" className="go" autoFocus onClick={() => apply(proposal.markdown)}>
            Accept
          </button>
          <button type="button" onClick={() => setProposal(null)}>
            Back
          </button>
        </div>
      </div>
    );
  }

  if (conversions.length === 0) return null;
  return (
    <div className="k-fld">
      <span className="k-fld-l">Turn into · {SHAPE_LABEL[from].toLowerCase()}</span>
      <div className="ag-menu" role="menu" aria-label={`Turn this ${SHAPE_LABEL[from].toLowerCase()} into`}>
        {exact.length > 0 && <div className="mg">Exact · no wait</div>}
        {exact.map((conversion) => (
          <button key={conversion.to} type="button" role="menuitem" className={`mi${possible(conversion) ? "" : " dis"}`} disabled={!possible(conversion)} onClick={() => propose(conversion)}>
            <i>{SHAPE_ICON[conversion.to] ?? "▢"}</i>
            <span>{SHAPE_LABEL[conversion.to]}</span>
            <small>{possible(conversion) ? conversion.note : unsuited(conversion)}</small>
          </button>
        ))}
        {modelWritten.length > 0 && <div className="mg">Asks the assistant</div>}
        {modelWritten.map((conversion) => (
          <button key={conversion.to} type="button" role="menuitem" className={`mi${aiModel ? "" : " dis"}`} disabled={!aiModel} onClick={() => ask(conversion)}>
            <i>{SHAPE_ICON[conversion.to] ?? "▢"}</i>
            <span>{SHAPE_LABEL[conversion.to]}</span>
            <small>{conversion.note}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Why an exact conversion is off for this block: the first thing it asks of the content that this block does not give. */
function unsuited(conversion: Conversion): string {
  return conversion.note.split("; ").find((part) => part.startsWith("each item")) ?? conversion.note;
}

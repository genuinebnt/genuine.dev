"use client";

import { useState } from "react";
import type { Node } from "@tiptap/pm/model";
import { CONVERSION_MATRIX, SHAPE_LABEL, conversionInstruction, convertShapeOnly, meaningDelta, shapeOf, type Conversion, type MeaningDelta, type Shape } from "../../lib/editor/convert";
import { Rendered } from "./Rendered";
import type { EditorSession } from "./useEditorSession";

type Proposal = { to: Shape; markdown: string; note: string; delta: MeaningDelta };

/** The Markdown of one top-level block: a directive's own source, or what the codec writes for a list. */
export function blockSource(session: EditorSession, node: Node): string {
  const { editor, renderer } = session;
  if (!editor) return "";
  if (node.type.name === "directive" || node.type.name === "rawBlock") return String(node.attrs.source ?? "").trim();
  return renderer.serialize(editor.schema.topNodeType.create(null, [node])).trim();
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
  const from = shapeOf(source);
  if (!editor || !from) return null;

  const conversions = CONVERSION_MATRIX[from];
  const exact = conversions.filter((conversion) => conversion.route === "shape" && convertShapeOnly(source, conversion.to) !== null);
  const blocked = conversions.filter((conversion) => conversion.route === "shape" && convertShapeOnly(source, conversion.to) === null);
  const modelWritten = conversions.filter((conversion) => conversion.route === "model");

  const propose = (conversion: Conversion) => {
    const markdown = convertShapeOnly(source, conversion.to);
    if (markdown) setProposal({ to: conversion.to, markdown, note: conversion.note, delta: meaningDelta(source, markdown) });
  };
  const apply = (markdown: string) => {
    editor.chain().focus().insertContentAt({ from: pos, to: pos + node.nodeSize }, renderer.parse(markdown).content ?? []).run();
    setProposal(null);
  };
  const ask = (conversion: Conversion) => void composer.run(conversionInstruction(from, conversion.to), { mode: "replace", from: pos, to: pos + node.nodeSize });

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
          <Rendered markdown={proposal.markdown} />
        </div>
        <div className="ed-md">
          <b>Changes</b>
          <span>{[proposal.note, proposal.delta.added.length ? `adds ${proposal.delta.added.map((word) => `“${word}”`).join(", ")}` : ""].filter(Boolean).join("; ") || "nothing"}</span>
          <b>Dropped</b>
          <span>{proposal.delta.dropped.length ? proposal.delta.dropped.map((statement) => `“${statement}”`).join(", ") : "nothing"}</span>
        </div>
        <div className="k-ai-acts">
          <button type="button" className="go" onClick={() => apply(proposal.markdown)}>
            Accept
          </button>
          <button type="button" onClick={() => setProposal(null)}>
            Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="k-fld">
      <span className="k-fld-l">Turn into · {SHAPE_LABEL[from].toLowerCase()}</span>
      {exact.length > 0 && (
        <>
          <span className="cap">Exact · no wait</span>
          <div className="chips">
            {exact.map((conversion) => (
              <button key={conversion.to} className="k-chip sm" type="button" data-tip={conversion.note || undefined} onClick={() => propose(conversion)}>
                {SHAPE_LABEL[conversion.to]}
              </button>
            ))}
          </div>
        </>
      )}
      {modelWritten.length > 0 && (
        <>
          <span className="cap">Asks the assistant</span>
          <div className="chips">
            {modelWritten.map((conversion) => (
              <button key={conversion.to} className="k-chip sm" type="button" disabled={!aiModel} data-tip={conversion.note || undefined} onClick={() => ask(conversion)}>
                {SHAPE_LABEL[conversion.to]}
              </button>
            ))}
          </div>
        </>
      )}
      {blocked.length > 0 && (
        <div className="chips">
          {blocked.map((conversion) => (
            <button key={conversion.to} className="k-chip sm" type="button" disabled data-tip={conversion.note}>
              {SHAPE_LABEL[conversion.to]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

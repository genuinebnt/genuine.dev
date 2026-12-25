"use client";

import { useState } from "react";
import type { Node } from "@tiptap/pm/model";
import { runAction } from "../../lib/actions/registry";
import { kindOf } from "../../lib/editor/blockKinds";
import { soleImage } from "../../lib/editor/blocks";
import { CONVERSION_MATRIX, SHAPE_LABEL, conversionInstruction, convertShapeOnly, meaningDelta, type Conversion, type MeaningDelta, type Shape } from "../../lib/editor/convert";
import { moveInMenu } from "../ui/menuFocus";
import LineIcon from "../ui/LineIcon";
import type { MenuIconName } from "../ui/menuIcons";
import { BLOCK_ICONS } from "./BlockIcon";
import { Rendered } from "./Rendered";
import type { EditorSession } from "./useEditorSession";

type Proposal = { to: Shape; markdown: string; note: string; delta: MeaningDelta };

/** How a shape is marked in the menu: as its block is in the insert lists, which know running text by another name. */
const SHAPE_ICONS: Readonly<Record<string, MenuIconName>> = { ...BLOCK_ICONS, prose: "paragraph" };

/** The Markdown of one top-level block: a directive's own source, or what the codec writes for a list. */
export function blockSource(session: EditorSession, node: Node): string {
  const { editor, renderer } = session;
  if (!editor) return "";
  if (node.type.name === "directive" || node.type.name === "rawBlock") return String(node.attrs.source ?? "").trim();
  return renderer.serialize(editor.schema.topNodeType.create(null, [node])).trim();
}

/** The shape a block converts from, or `null` when it has no conversions (nothing to offer). */
export function convertibleFrom(session: EditorSession, node: Node): Shape | null {
  if (soleImage(node)) return null;
  const source = blockSource(session, node);
  const from = kindOf(source) ?? (node.type.name === "paragraph" && source ? "prose" : null);
  return from && (CONVERSION_MATRIX[from]?.length ?? 0) > 0 ? from : null;
}

/**
 * "Turn into" for a list or a list-like directive (board "Editor assistant tools", "convert and make it
 * visual"): exact conversions need no model and show what they change before they are applied; the ones
 * that must choose wording go to the composer, whose card checks the answer.
 */
export function ConvertField({ session, pos, node, label = "Turn into" }: { session: EditorSession; pos: number; node: Node; label?: string }) {
  const { editor, composer, aiModel } = session;
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [unfitShown, setUnfitShown] = useState(false);
  const [allShown, setAllShown] = useState(false);
  const source = blockSource(session, node);
  const from = kindOf(source) ?? (node.type.name === "paragraph" && source ? "prose" : null);
  if (!editor || !from) return null;

  const conversions = CONVERSION_MATRIX[from] ?? [];
  const exact = conversions.filter((conversion) => conversion.route === "shape");
  const fits = exact.filter((conversion) => convertShapeOnly(source, conversion.to) !== null);
  const unfit = exact.filter((conversion) => !fits.includes(conversion));
  const modelWritten = conversions.filter((conversion) => conversion.route === "model");

  const unusual = modelWritten.filter(({ usual }) => !usual).length;

  const propose = (conversion: Conversion) => {
    const markdown = convertShapeOnly(source, conversion.to);
    if (markdown) setProposal({ to: conversion.to, markdown, note: conversion.note, delta: meaningDelta(source, markdown) });
  };
  const apply = (markdown: string) => {
    runAction("editor.putIn", { from: pos, to: pos + node.nodeSize, markdown });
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

  // What only the assistant can write is not offered while it is off.
  if (exact.length === 0 && (!aiModel || modelWritten.length === 0)) return null;
  const row = (conversion: Conversion, note: string, onClick?: () => void) => (
    <button key={conversion.to} type="button" role="menuitem" className={`mi${onClick ? "" : " dis"}`} disabled={!onClick} onClick={onClick}>
      <i>{conversion.to === "numbers" ? "1." : <LineIcon name={SHAPE_ICONS[conversion.to] ?? "blocks"} />}</i>
      <span>{SHAPE_LABEL[conversion.to]}</span>
      <small>{note}</small>
    </button>
  );
  const shape = SHAPE_LABEL[from].toLowerCase();
  return (
    <div className="k-fld">
      <span className="k-fld-l">{exact.length > 0 ? label : "With the assistant"}</span>
      {(fits.length > 0 || (aiModel && modelWritten.length > 0) || unfitShown) && (
        <div className="ed-rows" role="menu" aria-label={`Turn this ${shape} into`} onKeyDown={moveInMenu}>
          {fits.map((conversion) => row(conversion, conversion.note, () => propose(conversion)))}
          {aiModel && modelWritten.length > 0 && (
            <>
              {fits.length > 0 && <div className="mg">With the assistant</div>}
              {modelWritten.filter(({ usual }) => usual || allShown).map((conversion) => row(conversion, conversion.note, () => ask(conversion)))}
            </>
          )}
          {unfitShown && unfit.map((conversion) => row(conversion, unsuited(conversion)))}
        </div>
      )}
      {aiModel && unusual > 0 && !allShown && (
        <button type="button" className="ed-quiet" onClick={() => setAllShown(true)}>
          {unusual} more kinds of block
        </button>
      )}
      {unfit.length > 0 && !unfitShown && (
        <button type="button" className="ed-quiet" onClick={() => setUnfitShown(true)}>
          {unfit.length} more, if its content were different
        </button>
      )}
    </div>
  );
}

/** Why an exact conversion is off for this block: the first thing it asks of the content that this block does not give. */
function unsuited(conversion: Conversion): string {
  return conversion.note.split("; ").find((part) => part.startsWith("each item")) ?? conversion.note;
}

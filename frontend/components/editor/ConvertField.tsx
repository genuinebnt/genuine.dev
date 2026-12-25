"use client";

import { Fragment, useState, type CSSProperties } from "react";
import type { Node } from "@tiptap/pm/model";
import { runAction } from "../../lib/actions/registry";
import { kindOf } from "../../lib/editor/blockKinds";
import { soleImage } from "../../lib/editor/blocks";
import { CONVERSION_MATRIX, SHAPE_LABEL, conversionInstruction, convertShapeOnly, meaningDelta, type Conversion, type MeaningDelta, type Shape } from "../../lib/editor/convert";
import { turnTargets, type TurnTarget } from "../../lib/editor/turnTargets";
import { moveInMenu } from "../ui/menuFocus";
import LineIcon from "../ui/LineIcon";
import type { MenuIconName } from "../ui/menuIcons";
import { MenuDivider, MenuGroup, MenuRow, type MenuFaceProps } from "../ui/MenuRow";
import { BLOCK_ICONS } from "./BlockIcon";
import { Rendered } from "./Rendered";
import type { EditorSession } from "./useEditorSession";

type Proposal = { to: Shape; markdown: string; note: string; delta: MeaningDelta };

/** How a shape is marked in the menu: as its block is in the insert lists, which know running text by another name. */
const SHAPE_ICONS: Readonly<Record<string, MenuIconName>> = { ...BLOCK_ICONS, prose: "paragraph" };
const shapeMark = (shape: Shape): Pick<MenuFaceProps, "icon" | "glyph"> => (shape === "numbers" ? { glyph: "1." } : { icon: SHAPE_ICONS[shape] ?? "blocks" });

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

/** Shapes a block takes by itself, which the matrix knows by another name: one name is offered once. */
const SAME_SHAPE: Readonly<Record<Shape, TurnTarget>> = { prose: "paragraph", bullets: "bulletList", numbers: "orderedList", quote: "quote", details: "details", code: "code" };

/** What a conversion's note says is given up or added. What it asks of the content is met by every shape offered. */
const changeIn = (conversion: Conversion) => conversion.note.split("; ").filter((part) => !part.startsWith("each item")).join("; ");

/** Why an exact conversion is off for this block: the first thing it asks of the content that this block does not give. */
const missingFor = (conversion: Conversion) => conversion.note.split("; ").find((part) => part.startsWith("each item")) ?? conversion.note;

/**
 * What a list or a list-like block can become (board "Editor assistant tools", "convert and make it visual"). Exact
 * conversions need no model and are previewed before they are applied; the ones that must choose wording are
 * asked in the block's own box, where the answer is a version.
 */
export function useConversions(session: EditorSession, pos: number, node: Node) {
  const { editor, talks, aiModel } = session;
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [unfitShown, setUnfitShown] = useState(false);
  const [allShown, setAllShown] = useState(false);
  const source = blockSource(session, node);
  const from = convertibleFrom(session, node);
  const taken = new Set(turnTargets(node));
  const offered = editor && from ? CONVERSION_MATRIX[from].filter((conversion) => !taken.has(SAME_SHAPE[conversion.to])) : [];
  const exact = offered.filter((conversion) => conversion.route === "shape");
  const fits = exact.filter((conversion) => convertShapeOnly(source, conversion.to) !== null);
  const range = { from: pos, to: pos + node.nodeSize };
  return {
    from,
    fits,
    unfit: exact.filter((conversion) => !fits.includes(conversion)),
    // What only the assistant can write is not offered while it is off.
    written: aiModel ? offered.filter((conversion) => conversion.route === "model") : [],
    unfitShown,
    setUnfitShown,
    allShown,
    setAllShown,
    proposal,
    propose: (conversion: Conversion) => {
      const markdown = convertShapeOnly(source, conversion.to);
      if (markdown) setProposal({ to: conversion.to, markdown, note: changeIn(conversion), delta: meaningDelta(source, markdown) });
    },
    ask: (conversion: Conversion) => {
      if (from) talks.ask({ asked: `Turn it into ${SHAPE_LABEL[conversion.to].toLowerCase()}`, instruction: conversionInstruction(from, conversion.to), to: conversion.to, keepsWords: true, countedAs: "Turn into" }, { mode: "replace", ...range });
    },
    accept: () => {
      if (proposal) runAction("editor.putIn", { ...range, markdown: proposal.markdown });
      setProposal(null);
    },
    back: () => setProposal(null),
  };
}

const quoted = (words: string[]) => words.map((word) => `“${word}”`).join(", ");
const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

type Conversions = ReturnType<typeof useConversions>;

/** An exact conversion as it would look, and what it changes. */
function ConversionPreview({ from, proposal, accept, back }: { from: Shape; proposal: Proposal; accept: () => void; back: () => void }) {
  const { added, dropped } = proposal.delta;
  const clean = dropped.length === 0;
  return (
    <div className="ag-cardx" role="group" aria-label="Conversion preview">
      <div className="ph">
        <span>
          {SHAPE_LABEL[from]} → {SHAPE_LABEL[proposal.to]}
        </span>
        <span className="sp" />
        <span className="tp" style={{ "--c": clean ? "var(--grn)" : "var(--warn)" } as CSSProperties}>
          {clean ? "same words" : `${dropped.length} dropped`}
        </span>
      </div>
      <div className="pv">
        <Rendered proposed markdown={proposal.markdown} />
      </div>
      <div className="ed-md">
        <b>Changes</b>
        <span>{[proposal.note, added.length ? `adds ${quoted(added)}` : ""].filter(Boolean).join("; ") || "nothing"}</span>
        <b>Dropped</b>
        <span>{quoted(dropped) || "nothing"}</span>
      </div>
      <div className="k-ai-acts">
        {/* The row that was pressed is gone, so the focus moves to the answer's first action. */}
        <button type="button" className="go" autoFocus onClick={accept}>
          Accept
        </button>
        <button type="button" onClick={back}>
          Back
        </button>
      </div>
    </div>
  );
}

/** The kinds people often want of this one, and the rest under the names the insert menu has for them. */
function byUse(written: Conversion[]): { usual: Conversion[]; groups: [string, Conversion[]][]; others: number } {
  const others = written.filter(({ usual }) => !usual);
  const groups = [...new Set(others.map(({ group }) => group))].map((group): [string, Conversion[]] => [group, others.filter((conversion) => conversion.group === group)]);
  return { usual: written.filter(({ usual }) => usual), groups, others: others.length };
}

/** The conversions as rows of the block bar's "Turn into" menu, after the shapes the block takes by itself. What one changes is said in its preview. */
export function ConversionRows({ conversions, after }: { conversions: Conversions; /** Whether rows stand above these. */ after: boolean }) {
  const { fits, unfit, unfitShown, setUnfitShown, written, allShown, setAllShown, propose, ask } = conversions;
  const { usual, groups, others } = byUse(written);
  const row = (conversion: Conversion, onClick?: () => void) => (
    <MenuRow key={conversion.to} {...shapeMark(conversion.to)} disabled={!onClick} onClick={onClick}>
      {SHAPE_LABEL[conversion.to]}
    </MenuRow>
  );
  const reasons = [...new Set(unfit.map(missingFor))];
  return (
    <>
      {after && <MenuDivider />}
      {fits.map((conversion) => row(conversion, () => propose(conversion)))}
      {written.length > 0 && <MenuGroup>With the assistant</MenuGroup>}
      {usual.map((conversion) => row(conversion, () => ask(conversion)))}
      {others > 0 && (
        <MenuRow icon={allShown ? "up" : "more"} aria-expanded={allShown} onClick={() => setAllShown(!allShown)}>
          {allShown ? "Fewer kinds" : `${others} more kinds`}
        </MenuRow>
      )}
      {allShown &&
        groups.map(([group, kinds]) => (
          <Fragment key={group}>
            <MenuGroup>{group}</MenuGroup>
            {kinds.map((conversion) => row(conversion, () => ask(conversion)))}
          </Fragment>
        ))}
      {unfit.length > 0 && <MenuDivider />}
      {unfit.length > 0 && (
        <MenuRow icon={unfitShown ? "up" : "more"} aria-expanded={unfitShown} onClick={() => setUnfitShown(!unfitShown)}>
          {unfitShown ? "Fewer shapes" : `${unfit.length} more, with other content`}
        </MenuRow>
      )}
      {unfitShown &&
        reasons.map((reason) => (
          <Fragment key={reason}>
            <MenuGroup>{capitalised(reason)}</MenuGroup>
            {unfit.filter((conversion) => missingFor(conversion) === reason).map((conversion) => row(conversion))}
          </Fragment>
        ))}
    </>
  );
}

/** The preview in the place of the menu's rows, with the way back to them first. */
export function ConversionStep({ conversions, onDone }: { conversions: Conversions; onDone: () => void }) {
  const { from, proposal, accept, back } = conversions;
  if (!from || !proposal) return null;
  const { note, delta } = proposal;
  const said = [capitalised(note), delta.added.length ? `New words: ${quoted(delta.added)}` : "", delta.dropped.length ? `Drops ${quoted(delta.dropped)}` : "Keeps every word"];
  return (
    <>
      <MenuRow icon="previous" onClick={back}>
        Back
      </MenuRow>
      <MenuDivider />
      <MenuGroup>
        {SHAPE_LABEL[from]} → {SHAPE_LABEL[proposal.to]}
      </MenuGroup>
      <div className="ed-turned">
        <div className="pv">
          <Rendered proposed markdown={proposal.markdown} />
        </div>
        <p>{said.filter(Boolean).join(". ")}.</p>
        {/* The row that was pressed is gone, so the focus moves to the answer's first action. */}
        <button
          type="button"
          className="k-btn acc"
          autoFocus
          onClick={() => {
            onDone();
            accept();
          }}
        >
          Accept
        </button>
      </div>
    </>
  );
}

/** "Turn into" in the panel beside the text: the same conversions as a card of rows. */
export function ConvertField({ session, pos, node, label = "Turn into" }: { session: EditorSession; pos: number; node: Node; label?: string }) {
  const { from, fits, unfit, unfitShown, setUnfitShown, written, allShown, setAllShown, proposal, propose, ask, accept, back } = useConversions(session, pos, node);
  if (!from) return null;
  if (proposal) return <ConversionPreview from={from} proposal={proposal} accept={accept} back={back} />;
  if (fits.length + unfit.length + written.length === 0) return null;
  const { usual, groups, others } = byUse(written);
  const row = (conversion: Conversion, note: string, onClick?: () => void) => {
    const { icon, glyph } = shapeMark(conversion.to);
    return (
      <button key={conversion.to} type="button" role="menuitem" className={`mi${onClick ? "" : " dis"}`} disabled={!onClick} onClick={onClick}>
        <i>{icon ? <LineIcon name={icon} /> : glyph}</i>
        <span>{SHAPE_LABEL[conversion.to]}</span>
        {note && <small>{note}</small>}
      </button>
    );
  };
  return (
    <div className="k-fld">
      <span className="k-fld-l">{fits.length + unfit.length > 0 ? label : "With the assistant"}</span>
      {(fits.length > 0 || written.length > 0 || unfitShown) && (
        <div className="ed-rows" role="menu" aria-label={`Turn this ${SHAPE_LABEL[from].toLowerCase()} into`} onKeyDown={moveInMenu}>
          {fits.map((conversion) => row(conversion, changeIn(conversion), () => propose(conversion)))}
          {fits.length > 0 && written.length > 0 && <div className="mg">With the assistant</div>}
          {usual.map((conversion) => row(conversion, conversion.note, () => ask(conversion)))}
          {allShown &&
            groups.map(([group, kinds]) => (
              <Fragment key={group}>
                <div className="mg">{group}</div>
                {kinds.map((conversion) => row(conversion, conversion.note, () => ask(conversion)))}
              </Fragment>
            ))}
          {unfitShown && unfit.map((conversion) => row(conversion, missingFor(conversion)))}
        </div>
      )}
      {others > 0 && !allShown && (
        <button type="button" className="ed-quiet" onClick={() => setAllShown(true)}>
          {others} more kinds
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

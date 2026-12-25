"use client";

import type { ReactNode } from "react";
import CloseIcon from "../../ui/CloseIcon";
import { FIELDS, fieldSays, fromPicture, numbersOf, type Asked, type Fields } from "../../../lib/agent/blockAsk";
import BlockPicture, { SketchPicture, type Sketch } from "./BlockPicture";
import { FIELD_NAMES, type OpenField } from "./boxMenus";

type Shown = { asked: Asked; fields: Fields; /** The pictures that go along. */ sketches: readonly Sketch[]; titleOf: (ref: string) => string };

/** What a block will be made from, as far as it can be shown: the sketch it is read from, its numbers, or what its kind looks like. */
function Picture({ asked, fields, sketches }: Omit<Shown, "titleOf">) {
  const sketch = sketches.find(({ name }) => fields.data === fromPicture(name));
  return sketch ? <SketchPicture sketch={sketch} /> : <BlockPicture kind={asked.block.name} numbers={numbersOf(fields.data)} />;
}

const cardOf = (shown: Shown, about: string, children?: ReactNode) => (
  <>
    <Picture asked={shown.asked} fields={shown.fields} sketches={shown.sketches} />
    <span className="tx">
      <b>{shown.asked.block.label}</b>
      <small>{about}</small>
    </span>
    {children}
  </>
);

/**
 * One block asked for in the message being written (`.plate` of docs/redesign/ChatBlocks.html): its picture, the words it is about, and
 * its three fields. Where there is no room for them, the card itself opens the list of the three.
 */
export function BlockCard({ at, open, onOpen, onRemove, ...shown }: Shown & { at: number; open: OpenField | null; onOpen: (which: OpenField) => void; onRemove: () => void }) {
  const { asked, fields, titleOf } = shown;
  const { label } = asked.block;
  const isOpen = (field: OpenField["field"]) => open?.at === at && open.field === field;
  return (
    <div className="cz-plate" role="group" aria-label={label} data-block={at}>
      {cardOf(
        shown,
        asked.about || "say what it shows",
        <>
          <button type="button" className="rm" aria-label={`Take out ${label}`} onClick={onRemove}>
            <CloseIcon size={12} />
          </button>
          <button type="button" className="all" aria-haspopup="listbox" aria-expanded={isOpen("all")} aria-label={`Fill in ${label}`} onClick={() => onOpen({ at, field: "all" })} />
          <div className="fs">
            {FIELDS.map((field) => {
              const { text, chosen } = fieldSays(field, fields[field], titleOf);
              return (
                <button key={field} type="button" aria-haspopup="listbox" aria-expanded={isOpen(field)} className={isOpen(field) ? "on" : undefined} onClick={() => onOpen({ at, field })}>
                  <span>{FIELD_NAMES[field]}</span>
                  <em className={chosen ? "set" : undefined}>{text}</em>
                </button>
              );
            })}
          </div>
        </>,
      )}
    </div>
  );
}

/** A block a sent message asked for: what it was to be about, or what was filled in. */
export function SentBlock(shown: Shown) {
  const filled = FIELDS.flatMap((field) => (shown.fields[field] ? [fieldSays(field, shown.fields[field], shown.titleOf).text] : []));
  return <span className="cz-plate sent">{cardOf(shown, filled.join(", ") || shown.asked.about || "as it sees fit")}</span>;
}

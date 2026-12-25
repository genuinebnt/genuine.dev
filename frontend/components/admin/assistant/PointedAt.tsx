"use client";

import { Fragment } from "react";
import CloseIcon from "../../ui/CloseIcon";
import type { Pointer } from "../../../lib/agent/pointAt";
import { useKnownPointers, type Shown } from "./usePoints";

/** `text` with what it points at marked. */
export function Marked({ text, pointers }: { text: string; pointers: readonly Pointer[] }) {
  return (
    <>
      {pointers.map(({ start, end }, at) => (
        <Fragment key={start}>
          {text.slice(pointers[at - 1]?.end ?? 0, start)}
          <mark className="at">{text.slice(start, end)}</mark>
        </Fragment>
      ))}
      {text.slice(pointers.at(-1)?.end ?? 0)}
    </>
  );
}

/** The words of a sent message. */
export function SentWords({ text }: { text: string }) {
  return <Marked text={text} pointers={useKnownPointers(text)} />;
}

/** The card of one thing a message points at. */
export function PointCard({ shown, onRemove }: { shown: Shown; onRemove: () => void }) {
  return (
    <span className={`cz-pt${shown.missing ? " gone" : ""}`}>
      <span className="tx">
        <b>{shown.title}</b>
        <small>{shown.about}</small>
      </span>
      <button type="button" aria-label={`Stop pointing at ${shown.title}`} onClick={onRemove}>
        <CloseIcon size={12} />
      </button>
    </span>
  );
}

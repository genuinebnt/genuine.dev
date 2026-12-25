"use client";

import { Fragment, useMemo } from "react";
import CloseIcon from "../../ui/CloseIcon";
import { apart, blocksIn, type Asked } from "../../../lib/agent/blockAsk";
import type { SentFile } from "../../../lib/agent/files";
import type { Pointer } from "../../../lib/agent/pointAt";
import { SentBlock } from "./BlockCards";
import { useKnownPointers, useTitles, type Shown } from "./usePoints";

/** `text` with what it points at and the blocks it asks for marked. */
export function Marked({ text, pointers, asked }: { text: string; pointers: readonly Pointer[]; asked: readonly Asked[] }) {
  const marks = [...pointers.map(({ start, end }) => ({ start, end, is: "at" })), ...asked.map(({ start, end }) => ({ start, end, is: "tok" }))].sort((a, b) => a.start - b.start);
  return (
    <>
      {marks.map(({ start, end, is }, at) => (
        <Fragment key={start}>
          {text.slice(marks[at - 1]?.end ?? 0, start)}
          <mark className={is}>{text.slice(start, end)}</mark>
        </Fragment>
      ))}
      {text.slice(marks.at(-1)?.end ?? 0)}
    </>
  );
}

/** The words of a sent message, and under them the blocks it asked for with what was filled in. */
export function SentWords({ text, files = [] }: { text: string; files?: readonly SentFile[] }) {
  const { words, fields } = useMemo(() => apart(text), [text]);
  const asked = useMemo(() => blocksIn(words), [words]);
  const pointers = useKnownPointers(words);
  const titleOf = useTitles(fields.some((one) => Object.keys(one).length > 0));
  const sketches = useMemo(() => files.map((file) => ({ name: file.name, kept: file })), [files]);
  return (
    <>
      <Marked text={words} pointers={pointers} asked={asked} />
      {asked.length > 0 && (
        <span className="cz-plates">
          {asked.map((one, at) => (
            <SentBlock key={one.start} asked={one} fields={fields[at]} sketches={sketches} titleOf={titleOf} />
          ))}
        </span>
      )}
    </>
  );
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

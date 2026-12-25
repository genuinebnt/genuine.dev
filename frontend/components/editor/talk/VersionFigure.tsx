"use client";

import type { Node } from "@tiptap/pm/model";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { NumberedPart } from "../../../lib/editor/askChanges";
import { previewChanges, type AskedPart } from "../../../lib/editor/askBlock";
import { flowParts, type FlowPart } from "../../../lib/editor/askFlow";
import { isPicture } from "../../../lib/editor/askKinds";
import { markLines, markWords, newLines } from "../../../lib/editor/markChanges";
import { loadedRenderer } from "../../../lib/editor/renderWasm";
import type { Ticks } from "../../../lib/editor/talk";
import { withheldMedia } from "../../../lib/editor/withheldMedia";
import { activateRenderedDoc } from "../../DocInteractive";
import { FlowFigure } from "../drawing/FlowFigure";
import { LinesFigure } from "../drawing/LinesFigure";
import { ProposedCode } from "../drawing/ProposedCode";
import { Rendered } from "../Rendered";
import { changedAs } from "./answer";

type Parse = (markdown: string) => Node[];

const NOTHING: ReadonlySet<never> = new Set();
const TEXT = new Set(["paragraph", "heading", "bulletList", "orderedList", "taskList", "blockquote"]);

/**
 * A version in the item's own place, drawn as the site draws it, with what differs from `base` marked: words, lines of code, or the parts
 * of a drawing. `showsGone` also shows what was taken out of a text or of code; a comparison only marks what the other side lacks.
 */
export function VersionFigure({ markdown, base, ticks, showsGone, parse, picked = null, onPick = nothing }: {
  markdown: string;
  base: string;
  ticks?: Ticks;
  showsGone: boolean;
  parse: Parse;
  /** The part that is asked about, by its id. */
  picked?: string | null;
  onPick?: (part: AskedPart, focus: boolean) => void;
}) {
  const lines = useRef<NumberedPart[]>([]);
  const blocks = useMemo(() => parse(markdown), [parse, markdown]);
  const name = useMemo(() => changedAs(parse, markdown), [parse, markdown]);
  const was = useMemo(() => changedAs(parse, base), [parse, base]);
  if (!markdown) return <p className="it-none">Nothing is here yet.</p>;
  if (name === "code") {
    const block = was === "code" ? markLines(markdown, base, showsGone) : markdown;
    return <ProposedCode block={block} language={String(blocks[0].attrs.language ?? "")} />;
  }
  if (name === "flow") return <FlowVersion markdown={markdown} base={was === "flow" ? base : null} picked={picked} onPick={onPick} />;
  if (name)
    return (
      <LinesFigure
        directive={name}
        markdown={markdown}
        picked={picked}
        fresh={was === name ? freshIn(name, markdown, base, ticks) : NOTHING}
        onDrawn={(parts) => (lines.current = parts ?? [])}
        onPick={(id, focus) => pickOf(lines.current, id, focus, onPick)}
      />
    );
  if (blocks.length > 0 && blocks.every((block) => TEXT.has(block.type.name))) return <MarkedText markdown={markdown} base={base} showsGone={showsGone} />;
  const alt = blocks[0]?.type.name === "image" ? String(blocks[0].attrs.alt ?? "") : null;
  return (
    <>
      <Rendered markdown={markdown} interactive proposed />
      {alt !== null && <p className="it-alt">{alt ? <>Read out as: {alt}</> : "Nothing is read out for it yet."}</p>}
    </>
  );
}

const nothing = () => {};
function pickOf(parts: readonly AskedPart[], id: string, focus: boolean, onPick: (part: AskedPart, focus: boolean) => void) {
  const part = parts.find((one) => one.id === id);
  if (part) onPick(part, focus);
}

/** The lines or elements of `markdown` that are new. For a picture only the changes themselves know which they touched. */
function freshIn(name: string, markdown: string, base: string, ticks: Ticks | undefined): ReadonlySet<string | number> {
  if (!isPicture(name)) return newLines(markdown, base);
  return (ticks?.base === base && previewChanges(loadedRenderer(), ticks, new Set(ticks.on))?.fresh) || NOTHING;
}

const readFlow = (block: string): FlowPart[] => {
  const read = loadedRenderer().editFlow(block);
  return "ok" in read ? flowParts(read.ok.spec, read.ok.drawn.wide.edges) : [];
};
/** What a part is to a reader: an arrow keeps its number only while no other arrow comes before it. */
const saidBy = (part: FlowPart) => (part.kind === "box" ? `${part.box} ${part.name} ${part.tone}` : `${part.from} ${part.to} ${part.name}`);

function FlowVersion({ markdown, base, picked, onPick }: { markdown: string; base: string | null; picked: string | null; onPick: (part: AskedPart, focus: boolean) => void }) {
  // The author's own is drawn first, so that its boxes are seen to move to where the version has them.
  const [shown, setShown] = useState(base ?? markdown);
  useEffect(() => setShown(markdown), [markdown]);
  const parts = useMemo(() => readFlow(shown), [shown]);
  const fresh = useMemo(() => {
    if (base === null) return NOTHING;
    const known = new Set(readFlow(base).map(saidBy));
    return new Set(parts.filter((part) => !known.has(saidBy(part))).map(({ id }) => id));
  }, [parts, base]);
  return parts.length > 0 ? <FlowFigure markdown={shown} parts={parts} picked={picked} fresh={fresh} onPick={(id, focus) => pickOf(parts, id, focus, onPick)} /> : <Rendered markdown={markdown} interactive proposed />;
}

/** Running text with its new words marked, and the lost ones where they stood. */
function MarkedText({ markdown, base, showsGone }: { markdown: string; base: string; showsGone: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = host.current;
    if (!root) return;
    const draw = (text: string) => withheldMedia(loadedRenderer().render(text).html);
    root.innerHTML = draw(markdown);
    if (base) {
      const before = document.createElement("div");
      before.innerHTML = draw(base);
      markWords(root, before, showsGone);
    }
    return activateRenderedDoc(root);
  }, [markdown, base, showsGone]);
  return <div ref={host} className="nv-render px it-text" />;
}

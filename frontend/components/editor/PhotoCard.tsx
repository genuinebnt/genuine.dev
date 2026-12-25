"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { shrinkPicture } from "../../lib/agent/shrinkPicture";
import { inWords } from "../../lib/editor/drawingDrift";
import { mendSketch, MOST_WORDS, readPhoto, type Sketch, type SketchTools } from "../../lib/editor/fromPhoto";
import { quoted } from "../../lib/editor/madeUp";
import { lintMermaid } from "../../lib/editor/rustTypes";
import { lookBeside, lookBesideWritten } from "../../lib/editor/secondLook";
import { areaProps } from "../../lib/fieldKinds";
import { formulaProblem } from "../../lib/katex";
import { Checkbox } from "../ui/Checkbox";
import FillBar from "../ui/FillBar";
import { pictureOf } from "./drawing/pictureOf";
import { CheckRow, LookRow } from "./DiagramCard";
import { MarkedPicture } from "./MarkedPicture";
import { useInsertDrawing } from "./useInsertAt";
import type { Look } from "./useSecondLook";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";
import ErrorNote from "../ui/ErrorNote";

type Made = { sketch: Sketch; look: Look; /** Whether it goes into the post. */ wanted: boolean };
type Result = { made: Made[]; left: string[]; differs: string };

/** What the server takes of one picture. */
const MAX_BYTES = 4 * 1024 * 1024;
const TOO_LARGE = "That picture is too large. A photo or a smaller screenshot works.";

async function base64Of(file: Blob): Promise<string> {
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(new Error("the picture could not be read"));
    reader.readAsDataURL(file);
  });
}

/** "Insert it", "Insert both", "Insert two of the three". */
function insertWords(wanted: number, all: number): string {
  if (all === 1) return "Insert it";
  if (wanted < all) return `Insert ${inWords(wanted)} of the ${inWords(all)}`;
  return all === 2 ? "Insert both" : `Insert all ${inWords(all)}`;
}

/**
 * A block from a photo of a sketch (board AskDrawing.html, "Start from a photo, or from your own words"). The model says what is drawn and
 * what is in it, the renderer draws the block that shows it, and that is held beside the photo once before it is offered. A line from the
 * author can say what it is meant to be. The photo itself is not kept: it goes to the model without what the camera wrote into it, and is
 * gone when the card closes.
 */
export function PhotoCard({ session, place, onClose }: { session: EditorSession; place: { from: number; to: number }; onClose: () => void }) {
  const { editor, renderer, askWithPictures, aiModel, aiReason, aiSettings, aiSeesPictures } = session;
  const [photo, setPhoto] = useState<{ file: File; address: string } | null>(null);
  const [words, setWords] = useState("");
  /** What is being done, while something is. */
  const [now, setNow] = useState<string | null>(null);
  /** Why there is no result, or no newer one. */
  const [why, setWhy] = useState<string | null>(null);
  /** Stays on screen while the photo is read again, and when that comes to nothing. */
  const [result, setResult] = useState<Result | null>(null);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  /** The reading on screen; an answer for an earlier one is dropped. */
  const run = useRef(0);
  const insertAt = useInsertDrawing(session, place.from, place.to);
  const tools = useMemo<SketchTools>(() => ({ renderer, lint: lintMermaid, formulaProblem }), [renderer]);
  const field = useId();

  useEffect(() => () => void (run.current += 1), []);
  const address = photo?.address;
  useEffect(() => () => void (address && URL.revokeObjectURL(address)), [address]);

  const read = async () => {
    if (!photo || now !== null) return;
    const mine = (run.current += 1);
    const gone = () => run.current !== mine;
    const stop = (reason: string) => {
      setNow(null);
      setWhy(reason);
    };
    setWhy(null);
    setNow("Reading the photo");
    try {
      const encoded = await base64Of(photo.file);
      const found = await readPhoto((instruction, text) => askWithPictures(instruction, text, [encoded]), tools, words, gone);
      if (gone()) return;
      if (found.kind === "other") return stop(`The photo shows ${found.what}, which no block can show. Nothing was made. If that is not what it is, say so below.`);
      if (found.kind === "failed") return stop(`Nothing could be made of it: ${found.problems.join("; ")}. A photo taken straight on, in better light, often works, and so does a word below about what it is.`);
      const { sketches, left, differs } = found;
      if (sketches.length === 0) return stop(left.join(" "));
      setNow(sketches.length === 1 ? `Holding ${sketches[0].name.replace(/^an? /, "the ")} beside the photo` : "Holding them beside the photo");
      const made = await Promise.all(sketches.map((_, at) => holdBeside(session, tools, encoded, sketches, at, words)));
      if (gone()) return;
      setNow(null);
      setResult({ made: made.map((one) => ({ ...one, wanted: true })), left, differs });
    } catch (error) {
      if (gone()) return;
      session.aiFailed(error);
      stop("The AI did not answer. Nothing was changed.");
    }
  };

  const take = async (file: File | undefined) => {
    if (!file) return;
    let small: File;
    try {
      small = await shrinkPicture(file, MAX_BYTES);
    } catch {
      return setWhy("This browser cannot open that file as a picture.");
    }
    if (small.size > MAX_BYTES) return setWhy(TOO_LARGE);
    run.current += 1;
    setPhoto({ file: small, address: URL.createObjectURL(small) });
    setNow(null);
    setWhy(null);
    setResult(null);
  };

  const wanted = result?.made.filter((one) => one.wanted) ?? [];
  const insert = () => {
    if (!insertAt(wanted.map(({ sketch }) => sketch.block).join("\n\n")) || !editor) return;
    // What is written on a board or a slide may be somebody else's words, and the assistant is told so.
    editor.emit("filesImported", { editor });
    onClose();
  };
  const want = (at: number, on: boolean) => setResult((shown) => shown && { ...shown, made: shown.made.map((one, index) => (index === at ? { ...one, wanted: on } : one)) });

  const isRead = result !== null;
  useEffect(() => {
    if (isRead && canvas.current) putInOrder(canvas.current);
  }, [isRead]);
  const cannot = !aiModel ? (aiReason ?? "The AI is off.") : !aiSeesPictures ? "The model you chose reads no pictures. Pick one that does to use a photo." : null;
  const line = now ? "reading" : isRead ? "ready to insert" : why && photo ? "nothing made" : photo ? "ready to read" : "waiting for a photo";
  return (
    <div className="ag-cardx" role="group" aria-label="From a photo or a sketch">
      <ResultHead title="✦ From a photo" line={line} />
      {cannot ? (
        <p className="sub">
          {cannot} <Link href={aiModel ? "/admin/settings/ai?tab=models" : aiSettings}>Open Settings → AI</Link>
        </p>
      ) : (
        <>
          {!photo && (
            <button
              type="button"
              className="ag-drop"
              data-drag={dragging || undefined}
              onClick={() => picker.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                void take(event.dataTransfer.files[0]);
              }}
            >
              <b>{dragging ? "Drop it here" : "Photograph a sketch, or pick a picture"}</b>
              <small>Boxes and arrows, a chart, a table, a timeline, a formula: it becomes the block that shows it. The photo goes to your AI provider and is not kept.</small>
            </button>
          )}
          {photo && (
            <div className="ag-two">
              <div className="ag-photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.address} alt="Your photo" onLoad={() => actions.current?.scrollIntoView({ block: "nearest" })} />
                {now === null && (
                  <button type="button" onClick={() => picker.current?.click()}>
                    Another photo
                  </button>
                )}
              </div>
              {result && (
                <div ref={canvas} className="ag-made" data-old={now !== null || undefined}>
                  {result.made.map(({ sketch, look, wanted }, at) => (
                    <section key={at} aria-label={sketch.name.replace(/^an? /, "")}>
                      <div className="ag-shape ag-drawn" data-on={wanted || undefined}>
                        <MarkedPicture block={sketch.block} madeUp={sketch.unsure} />
                      </div>
                      {result.made.length > 1 && (
                        <Checkbox checked={wanted} onChange={(on) => want(at, on)}>
                          Insert {sketch.name.replace(/^an? /, "the ")}
                        </Checkbox>
                      )}
                      <SketchChecks sketch={sketch} look={look} />
                    </section>
                  ))}
                </div>
              )}
            </div>
          )}
          {result && (result.differs || result.left.length > 0) && (
            <div className="ag-tbl">
              {result.differs && <CheckRow tone="w" title="Your description and the photo differ" detail={result.differs} />}
              {result.left.map((what) => (
                <CheckRow key={what} tone="w" title="Not made" detail={what} />
              ))}
            </div>
          )}
          {now && (
            <>
              <FillBar fraction={null} />
              <p className="sub" role="status">
                {now}
              </p>
            </>
          )}
          {why && (
            <ErrorNote>
              {why}
            </ErrorNote>
          )}
          {photo && (
            <>
              <div className="ag-say">
                <label htmlFor={field}>
                  What is it? <small>optional</small>
                </label>
                <textarea
                  {...areaProps("chat")}
                  id={field}
                  className="k-inp"
                  rows={2}
                  maxLength={MOST_WORDS}
                  placeholder="A bar chart of p99 per lock type, in ms"
                  value={words}
                  onChange={(event) => setWords(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    void read();
                  }}
                />
              </div>
              <div ref={actions} className="k-ai-acts">
                {result && (
                  <button type="button" className="go" disabled={wanted.length === 0 || now !== null} onClick={insert}>
                    {insertWords(wanted.length, result.made.length)}
                  </button>
                )}
                <button type="button" className={isRead ? undefined : "go"} disabled={now !== null} onClick={() => void read()}>
                  {isRead || why ? "Read again" : "Make the block"}
                </button>
                <button type="button" onClick={onClose}>
                  Discard
                </button>
              </div>
            </>
          )}
          <input
            ref={picker}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            aria-label="A photo of a sketch"
            hidden
            onChange={(event) => {
              void take(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </>
      )}
    </div>
  );
}

/** What the photo was read as, and what to check before it goes in. */
function SketchChecks({ sketch: { name, size, unsure, estimated, faults }, look }: { sketch: Sketch; look: Look }) {
  return (
    <div className="ag-tbl">
      <CheckRow tone="" live title={`Read as ${name}${size ? `: ${size}` : ""}`} />
      {estimated && <CheckRow tone="w" title="The numbers are read off the scale" detail="Check them against the photo. The title says they are estimated until you change it." />}
      {unsure.length > 0 && <CheckRow tone="w" title={`Hard to read: ${quoted(unsure.map(({ label }) => label))}`} detail="Marked above. Spell it below and read again, or change it once it is in the post." />}
      <LookRow look={look} beside="the photo" />
      {faults.map((message) => (
        <CheckRow key={message} tone="w" title="Check this" detail={message} />
      ))}
    </div>
  );
}

/** Has the parts appear one after the other, in the order they are read. */
function putInOrder(canvas: HTMLElement) {
  for (const svg of canvas.querySelectorAll("svg")) {
    const parts = [...svg.querySelectorAll<SVGElement>("[data-part]")].map((part) => ({ part, box: part.getBoundingClientRect() }));
    parts.sort((a, b) => a.box.top + a.box.left - b.box.top - b.box.left).forEach(({ part }, at) => part.style.setProperty("--at", String(at)));
  }
}

/** Shows the model the photo and the block made from it, and has the differences put right. A look that fails leaves the block as it is. */
async function holdBeside({ askWithPictures }: EditorSession, tools: SketchTools, photo: string, sketches: readonly Sketch[], at: number, words: string): Promise<{ sketch: Sketch; look: Look }> {
  const sketch = sketches[at];
  const undone = (why: string) => ({ sketch, look: { name: "not-done", why } as const });
  const only = sketches.length > 1 ? `The photo holds ${inWords(sketches.length)} drawings. This is only number ${at + 1}, ${sketch.name}: leave the others out.` : "";
  try {
    const isDrawn = sketch.kind === "flow" || sketch.kind === "sequence";
    const png = isDrawn ? await pictureOf(sketch.block) : null;
    if (isDrawn && !png) return undone("This browser could not make a picture of the drawing");
    const found = png
      ? await lookBeside((instruction, text) => askWithPictures(instruction, text, [photo, png]), only)
      : await lookBesideWritten((instruction, text) => askWithPictures(instruction, text, [photo]), sketch.block, only);
    if (!found) return undone("The answer could not be read");
    if (found.length === 0) return { sketch, look: { name: "fine" } };
    const mended = await mendSketch((instruction, text) => askWithPictures(instruction, text, [photo]), tools, sketch, found, words);
    return mended && mended.block !== sketch.block ? { sketch: mended, look: { name: "mended", found } } : { sketch, look: { name: "found", found } };
  } catch {
    return undone("The AI did not answer");
  }
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { shrinkPicture } from "../../lib/agent/shrinkPicture";
import { mendPhoto, readPhoto } from "../../lib/editor/diagramSpec";
import { inWords } from "../../lib/editor/drawingDrift";
import { quoted, type MadeUp } from "../../lib/editor/madeUp";
import type { DiagramCompiled } from "../../lib/editor/renderWasm";
import { lookBeside } from "../../lib/editor/secondLook";
import { pictureOf } from "./drawing/pictureOf";
import { CheckRow, LookRow } from "./DiagramCard";
import { MarkedPicture } from "./MarkedPicture";
import { useInsertDrawing } from "./useInsertAt";
import type { Look } from "./useSecondLook";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";

type State =
  | { name: "waiting"; why: string | null }
  | { name: "reading"; now: string }
  | { name: "stopped"; why: string }
  | { name: "drawn"; compiled: DiagramCompiled; unsure: MadeUp[]; look: Look };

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

const plural = (count: number, what: string) => `${inWords(count)} ${what}${count === 1 ? "" : what.endsWith("x") ? "es" : "s"}`;
const sentence = (words: string) => `${words[0].toUpperCase()}${words.slice(1)}`;

/**
 * A drawing from a photo (board AskDrawing.html, "Start from a photo, or from your own words"): the boxes and arrows in the picture,
 * written down by the model and drawn by the renderer, then held beside the photo once before it is shown. The photo itself is not kept:
 * it goes to the model without what the camera wrote into it, and is gone when the card closes.
 */
export function PhotoCard({ session, place, onClose }: { session: EditorSession; place: { from: number; to: number }; onClose: () => void }) {
  const { editor, renderer, askWithPictures, aiModel, aiReason, aiSettings, aiSeesPictures } = session;
  const [state, setState] = useState<State>({ name: "waiting", why: null });
  const [photo, setPhoto] = useState<{ file: File; address: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  /** The reading on screen; an answer for an earlier photo is dropped. */
  const run = useRef(0);
  const insertAt = useInsertDrawing(session, place.from, place.to);

  useEffect(() => () => void (run.current += 1), []);
  const address = photo?.address;
  useEffect(() => () => void (address && URL.revokeObjectURL(address)), [address]);

  const read = async (file: File) => {
    const mine = (run.current += 1);
    const gone = () => run.current !== mine;
    setState({ name: "reading", now: "Reading the photo" });
    try {
      const encoded = await base64Of(file);
      const found = await readPhoto((instruction, text) => askWithPictures(instruction, text, [encoded]), renderer, "The photo is attached.", gone);
      if (gone()) return;
      if (found.kind === "other") return setState({ name: "stopped", why: `The photo shows ${found.what}, not boxes joined by arrows. Nothing was drawn.` });
      if (found.kind === "failed") return setState({ name: "stopped", why: `It could not be drawn: ${found.problems.join("; ")}. A photo taken straight on, in better light, often works.` });
      setState({ name: "reading", now: "Holding the drawing beside the photo" });
      const { compiled, look } = await holdBeside(session, encoded, found.compiled);
      if (gone()) return;
      setState({ name: "drawn", compiled, unsure: found.unsure.map((label) => ({ label, what: "words" })), look });
    } catch (error) {
      if (gone()) return;
      session.aiFailed(error);
      setState({ name: "stopped", why: "The AI did not answer. Nothing was changed." });
    }
  };

  const take = async (file: File | undefined) => {
    if (!file) return;
    let small: File;
    try {
      small = await shrinkPicture(file, MAX_BYTES);
    } catch {
      return setState({ name: "waiting", why: "This browser cannot open that file as a picture." });
    }
    if (small.size > MAX_BYTES) return setState({ name: "waiting", why: TOO_LARGE });
    setPhoto({ file: small, address: URL.createObjectURL(small) });
    void read(small);
  };

  const insert = (block: string) => {
    if (!insertAt(block) || !editor) return;
    // What is written on a board or a slide may be somebody else's words, and the assistant is told so.
    editor.emit("filesImported", { editor });
    onClose();
  };

  const drawn = state.name === "drawn" ? state : null;
  const block = drawn?.compiled.block;
  useEffect(() => {
    if (block !== undefined && canvas.current) putInOrder(canvas.current);
  }, [block]);
  const cannot = !aiModel ? (aiReason ?? "The AI is off.") : !aiSeesPictures ? "The model you chose reads no pictures. Pick one that does to redraw a photo." : null;
  return (
    <div className="ag-cardx" role="group" aria-label="Drawing from a photo">
      <ResultHead title="✦ From a photo" line={{ waiting: "waiting for a photo", reading: "reading", stopped: "not drawn", drawn: "ready to insert" }[state.name]} finished={state.name === "stopped"} />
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
              <b>{dragging ? "Drop it here" : "Photograph a whiteboard, or pick a picture"}</b>
              <small>Boxes and arrows, by hand or on screen. The photo goes to your AI provider and is not kept.</small>
            </button>
          )}
          {state.name === "waiting" && state.why && (
            <div className="issue" role="alert">
              {state.why}
            </div>
          )}
          {state.name === "reading" && (
            <>
              <div className="bar" aria-hidden="true">
                <u />
              </div>
              <p className="sub" role="status">
                {state.now}
              </p>
            </>
          )}
          {photo && (
            <div className="ag-two">
              <div className="ag-photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.address} alt="The photo to redraw" />
                {state.name !== "reading" && (
                  <button type="button" onClick={() => picker.current?.click()}>
                    Another photo
                  </button>
                )}
              </div>
              {drawn && (
                <div ref={canvas} className="ag-shape ag-drawn" data-on>
                  <MarkedPicture block={drawn.compiled.block} madeUp={drawn.unsure} />
                </div>
              )}
            </div>
          )}
          {state.name === "stopped" && (
            <div className="issue" role="status">
              {state.why}
            </div>
          )}
          {drawn && (
            <div className="ag-tbl">
              <CheckRow tone="" live title={`${sentence(plural(drawn.compiled.compiled.nodes.length, "box"))} and ${plural(drawn.compiled.compiled.edges.length, "arrow")} found in the photo`} />
              {drawn.unsure.length > 0 && <CheckRow tone="w" title={`Hard to read: ${quoted(drawn.unsure.map(({ label }) => label))}`} detail="Marked in the drawing. Tap it after you insert it to rename it." />}
              <LookRow look={drawn.look} beside="the photo" />
            </div>
          )}
          {photo && state.name !== "reading" && (
            <div className="k-ai-acts">
              {drawn && (
                <button type="button" className="go" onClick={() => insert(drawn.compiled.block)}>
                  Insert it
                </button>
              )}
              <button type="button" onClick={() => void read(photo.file)}>
                Read again
              </button>
              <button type="button" onClick={onClose}>
                Discard
              </button>
            </div>
          )}
          <input
            ref={picker}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            aria-label="A photo of a drawing"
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

/** Has the parts appear one after the other, in the order they are read. */
function putInOrder(canvas: HTMLElement) {
  for (const svg of canvas.querySelectorAll("svg")) {
    const parts = [...svg.querySelectorAll<SVGElement>("[data-part]")].map((part) => ({ part, box: part.getBoundingClientRect() }));
    parts.sort((a, b) => a.box.top + a.box.left - b.box.top - b.box.left).forEach(({ part }, at) => part.style.setProperty("--at", String(at)));
  }
}

/** Shows the model the photo and the drawing made from it, and has the differences put right. A look that fails leaves the drawing as it is. */
async function holdBeside({ renderer, askWithPictures }: EditorSession, photo: string, compiled: DiagramCompiled): Promise<{ compiled: DiagramCompiled; look: Look }> {
  const undone = (why: string) => ({ compiled, look: { name: "not-done", why } as const });
  try {
    const png = await pictureOf(compiled.block);
    if (!png) return undone("This browser could not make a picture of the drawing");
    const found = await lookBeside((instruction, text) => askWithPictures(instruction, text, [photo, png]));
    if (!found) return undone("The answer could not be read");
    if (found.length === 0) return { compiled, look: { name: "fine" } };
    const mended = await mendPhoto((instruction, text) => askWithPictures(instruction, text, [photo]), renderer, compiled.block, found);
    return mended && mended.block !== compiled.block ? { compiled: mended, look: { name: "mended", found } } : { compiled, look: { name: "found", found } };
  } catch {
    return undone("The AI did not answer");
  }
}

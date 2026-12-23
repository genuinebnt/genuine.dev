"use client";

import { copyText } from "../../lib/copyCheck";
import { useEffect, useRef, useState } from "react";
import { cssTranslation, writeChoreography, type Choreographed } from "../../lib/editor/choreography";
import { Slider } from "../ui/Slider";
import { useHeldRange } from "./useHeldRange";
import { ResultHead } from "./ResultHead";
import type { EditorSession } from "./useEditorSession";

type State = { name: "writing" } | { name: "failed" } | { name: "done"; written: Choreographed };

const STEP_MS = 20;

/**
 * Animate this diagram (Agent board, "Animate a diagram on your motion tokens"): the model orders what happens to the drawing's
 * parts, the renderer compiles it to stepped frames (a `:::diagram-sequence`, which a reader controls and which needs no
 * reduced-motion path), a timeline previewed here with a scrubber, and CSS on the motion tokens. Nothing plays by itself and
 * nothing is placed until the owner presses.
 */
export function ChoreographyCard({ session, svg, block, source, onClose }: { session: EditorSession; svg: string; block: { from: number; to: number }; source: string; onClose: () => void }) {
  const { editor, renderer } = session;
  const [state, setState] = useState<State>({ name: "writing" });
  const [round, setRound] = useState(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const animations = useRef<Animation[]>([]);
  const held = useHeldRange(editor, block.from, block.to);

  useEffect(() => {
    let cancelled = false;
    setState({ name: "writing" });
    setTime(0);
    setPlaying(false);
    writeChoreography(session.ask, renderer, svg, source, () => cancelled)
      .then((written) => !cancelled && setState({ name: "done", written }))
      .catch((error) => {
        if (cancelled) return;
        session.aiFailed(error);
        setState({ name: "failed" });
      });
    return () => {
      cancelled = true;
    };
    // Starts when the card opens and on "Write it again".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const compiled = state.name === "done" && state.written.ok ? state.written.compiled : null;

  // The timeline as paused animations on the preview's own elements, so the scrubber shows the real curves.
  useEffect(() => {
    const root = stage.current;
    if (!root || !compiled) return;
    const made: Animation[] = [];
    // Only a part's first change of a property shows its "from" before it starts; a later one that did would undo the change before it.
    const begun = new Set<string>();
    for (const tween of compiled.timeline) {
      const element = root.querySelector<SVGElement>(`#${CSS.escape(tween.target)}`);
      if (!element) continue;
      const base = tween.property === "transform" ? cssTranslation(element.getAttribute("transform")) : "";
      if (base === null) continue;
      const frames = [{ [tween.property]: tween.from + base }, { [tween.property]: tween.to + base }];
      const key = `${tween.target}|${tween.property}`;
      const animation = element.animate(frames, { delay: tween.start_ms, duration: tween.duration_ms, easing: tween.easing, fill: begun.has(key) ? "forwards" : "both" });
      begun.add(key);
      animation.pause();
      made.push(animation);
    }
    animations.current = made;
    return () => made.forEach((animation) => animation.cancel());
  }, [compiled]);

  useEffect(() => {
    for (const animation of animations.current) animation.currentTime = time;
  }, [time, compiled]);

  useEffect(() => {
    if (!playing || !compiled) return;
    const total = compiled.total_ms;
    const began = performance.now() - time;
    let frame = 0;
    const tick = (now: number) => {
      const next = Math.min(total, now - began);
      setTime(next);
      if (next >= total) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // The clock restarts from the scrubbed time only when playing starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const play = () => {
    if (!compiled) return;
    // A reader who asked for less motion gets the end state, not the movement.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTime(compiled.total_ms);
      return;
    }
    if (time >= compiled.total_ms) setTime(0);
    setPlaying((now) => !now);
  };

  const place = (where: "replace" | "after") => {
    if (!editor || !compiled) return;
    const { from, to, changed } = held();
    if (changed) {
      session.notify({ icon: "!", tone: "var(--warn)", text: "The diagram changed since", detail: "run Animate this diagram again" });
      onClose();
      return;
    }
    const content = renderer.parse(compiled.block).content ?? [];
    const at = where === "replace" ? { from, to } : to;
    editor.chain().focus().insertContentAt(at, content).run();
    onClose();
  };

  const copyCss = async () => {
    if (!compiled) return;
    const copied = await copyText(compiled.css);
    session.notify(
      copied
        ? { icon: "✓", tone: "var(--grn)", text: "CSS copied", detail: "it selects by id, so use it on one diagram per page" }
        : { icon: "!", tone: "var(--warn)", text: "Copy was blocked", detail: "the browser did not allow the clipboard here" },
    );
  };

  const written = state.name === "done" ? state.written : null;
  const frames = compiled?.frames ?? [];
  return (
    <div className="ag-cardx" role="group" aria-label="Animate this diagram">
      <ResultHead title="✦ Animate" line={state.name === "writing" ? "writing" : written?.ok ? "ready to insert" : "could not be made"} finished={state.name === "failed"}>
        <span className="tp">steps a reader controls</span>
      </ResultHead>
      {state.name === "writing" && (
        <>
          <div className="bar" aria-hidden="true">
            <u />
          </div>
          <p className="sub" role="status">
            Ordering the steps
          </p>
        </>
      )}
      {state.name === "failed" && <div className="issue">The AI did not answer. Nothing was changed.</div>}
      {written && !written.ok && (
        <div className="issue">
          The steps could not be compiled after {written.tries} tries: {written.problems.join("; ")}. Nothing was changed.
        </div>
      )}
      {compiled && (
        <>
          <div className="ag-diag" ref={stage} dangerouslySetInnerHTML={{ __html: frames[0]?.svg ?? "" }} />
          <div className="ag-tw">
            <button type="button" onClick={play}>
              {playing ? "Pause" : "Play"}
            </button>
            <Slider label="Timeline" min={0} max={compiled.total_ms} step={STEP_MS} value={Math.round(time / STEP_MS) * STEP_MS} onChange={(value) => { setPlaying(false); setTime(value); }} valueText={`${(time / 1000).toFixed(1)} of ${(compiled.total_ms / 1000).toFixed(1)} seconds`} />
            <span className="ag-cnt">{(compiled.total_ms / 1000).toFixed(1)} s</span>
          </div>
          <div className="ag-tbl">
            {frames.slice(1).map((frame, index) => (
              <div key={`${index}-${frame.caption}`} className="ag-ln">
                <span className="ag-sv" aria-hidden="true" />
                <span>
                  <b>{frame.caption}</b>
                  <small>step {index + 1} of {frames.length - 1}</small>
                </span>
                <span />
              </div>
            ))}
            {compiled.warnings.map((warning) => (
              <div key={warning} className="ag-ln">
                <span className="ag-sv w" aria-hidden="true" />
                <span>
                  <b>Check this</b>
                  <small>{warning}</small>
                </span>
                <span />
              </div>
            ))}
          </div>
          <p className="cap">Placed as stepped frames: nothing plays on its own, so there is no reduced-motion path to forget. The CSS is a second form, with its own reduced-motion block.</p>
          <div className="k-ai-acts">
            <button className="go" type="button" onClick={() => place("replace")}>
              Replace the diagram with the steps
            </button>
            <button type="button" onClick={() => place("after")}>
              Add them after it
            </button>
            <button type="button" onClick={() => void copyCss()}>
              Copy CSS
            </button>
            <button type="button" onClick={() => setRound((n) => n + 1)}>
              Write it again
            </button>
            <button type="button" onClick={onClose}>
              Discard
            </button>
          </div>
        </>
      )}
      {(state.name === "failed" || (written && !written.ok)) && (
        <div className="k-ai-acts">
          <button type="button" onClick={() => setRound((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

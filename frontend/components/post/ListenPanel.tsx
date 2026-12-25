"use client";

import type { ReactNode } from "react";
import LineIcon from "../ui/LineIcon";
import { ProgressLine } from "../ui/ProgressLine";
import { SPEEDS } from "../../lib/readAloud";
import type { ReadAloud } from "./useSpeech";

/** What the voice reads at a time, as the panel names it. */
const UNITS = { paragraph: { word: "paragraph", mark: "¶" }, sentence: { word: "sentence", mark: "Sentence" } };

/** The Listen panel (ReaderPlus board): play or pause, where the voice is, speed, and skips. */
export function ListenPanel({ listen, unit = "paragraph", back, className = "rdl-panel" }: { listen: ReadAloud; unit?: keyof typeof UNITS; back?: ReactNode; className?: string }) {
  const { word, mark } = UNITS[unit];
  const started = listen.count > 0;
  const percent = started ? Math.round((listen.index / listen.count) * 100) : 0;
  return (
    <div className={`${className} rdl-listen ls`} role="group" aria-label="Listen">
      {back}
      <div className="ls-top">
        <button className="ls-play" type="button" aria-label={listen.playing ? "Pause" : "Play"} onClick={listen.toggle}>
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            {listen.playing ? <path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" /> : <path d="M4.5 2.5v11l9-5.5z" />}
          </svg>
        </button>
        <span className="ls-now">
          <b>{started ? `${mark} ${listen.index + 1} of ${listen.count}` : "Read this aloud"}</b>
          <span>{started ? `about ${listen.minutesLeft} min left` : "in your device's voice"}</span>
        </span>
      </div>
      <ProgressLine percent={percent} />
      <div className="ls-row">
        <span className="k-lab">Speed</span>
        <span className="k-seg" role="group" aria-label="Speed">
          {SPEEDS.map((speed) => (
            <button
              key={speed}
              type="button"
              className={listen.speed === speed ? "on" : ""}
              aria-pressed={listen.speed === speed}
              onClick={() => listen.setSpeed(speed)}
            >
              {speed}×
            </button>
          ))}
        </span>
      </div>
      <div className="ls-row">
        <span className="k-lab">Skip</span>
        <span className="k-seg" role="group" aria-label="Skip">
          <button type="button" aria-label={`Previous ${word}`} disabled={!started} onClick={() => listen.skip(-1)}>
            <LineIcon name="previous" size={13} /> Back
          </button>
          <button type="button" aria-label={`Next ${word}`} disabled={!started} onClick={() => listen.skip(1)}>
            Next <LineIcon name="next" size={13} />
          </button>
        </span>
      </div>
    </div>
  );
}

"use client";

import { SPEEDS } from "../../lib/readAloud";
import type { ReadAloud } from "./useReadAloud";

/** The Listen panel (ReaderPlus board): play or pause, where the voice is, speed, and paragraph skips. */
export function ListenPanel({ listen }: { listen: ReadAloud }) {
  const started = listen.count > 0;
  const percent = started ? Math.round((listen.index / listen.count) * 100) : 0;
  return (
    <div className="rdl-panel rdl-listen ls" role="group" aria-label="Listen">
      <div className="ls-top">
        <button className="ls-play" type="button" aria-label={listen.playing ? "Pause" : "Play"} onClick={listen.toggle}>
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            {listen.playing ? <path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" /> : <path d="M4.5 2.5v11l9-5.5z" />}
          </svg>
        </button>
        <span className="ls-now">
          <b>{started ? `¶ ${listen.index + 1} of ${listen.count}` : "Read this aloud"}</b>
          <span>{started ? `about ${listen.minutesLeft} min left` : "in your device's voice"}</span>
        </span>
      </div>
      <div className="ls-bar" aria-hidden="true">
        <u style={{ width: `${percent}%` }} />
      </div>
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
          <button type="button" aria-label="Previous paragraph" disabled={!started} onClick={() => listen.skip(-1)}>
            ‹ ¶
          </button>
          <button type="button" aria-label="Next paragraph" disabled={!started} onClick={() => listen.skip(1)}>
            ¶ ›
          </button>
        </span>
      </div>
    </div>
  );
}

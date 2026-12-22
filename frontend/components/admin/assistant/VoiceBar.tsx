"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_SECONDS, clock } from "../../../lib/agent/speech";
import { Icon } from "./icons";
import type { Dictation } from "./useDictation";

/** How often a bar is added, and how many are kept: more than the widest composer shows. */
const BAR_EVERY_MS = 70;
const BARS = 160;
/** Ordinary speech is about 0.05 to 0.2 on the meter; this makes it fill the bar without a shout going over. */
const loudness = (level: number) => Math.min(1, Math.sqrt(level * 4));

/** What stands where the composer's controls were while the owner speaks: give up, the voice as it is heard, the time, done. */
export default function VoiceBar({ state, listener, onDone, onCancel }: { state: Extract<Dictation, { phase: "opening" | "listening" | "writing" }>; /** Who writes the words down. */ listener: string; onDone: () => void; onCancel: () => void }) {
  const done = useRef<HTMLButtonElement>(null);
  const listening = state.phase === "listening" ? state : null;

  // The microphone button that was pressed is gone, so the next press of the same key finishes.
  useEffect(() => {
    if (listening) done.current?.focus();
  }, [listening]);

  return (
    <div className="cz-voice" role="group" aria-label="Speaking">
      <button type="button" className="cz-round" aria-label="Throw the recording away" data-tip="Throw it away · esc" onClick={onCancel}>
        <Icon name="close" />
      </button>
      {listening ? <Voice since={listening.since} level={listening.level} /> : <span className="cz-say" role="status">{state.phase === "opening" ? "Opening the microphone…" : "Writing down what you said…"}</span>}
      {listening && (
        <button ref={done} type="button" className="send" aria-label="Done speaking" data-tip="Done" onClick={onDone}>
          <Icon name="check" size={16} />
        </button>
      )}
      {listening && <p className="cz-say">Your voice goes to {listener} to be written down. This site keeps no recording.</p>}
    </div>
  );
}

function Voice({ since, level }: { since: number; level: () => number }) {
  const [heard, setHeard] = useState<{ bars: number[]; seconds: number }>({ bars: [], seconds: 0 });
  useEffect(() => {
    const timer = window.setInterval(() => {
      const bar = loudness(level());
      setHeard(({ bars }) => ({ bars: [...bars.slice(1 - BARS), bar], seconds: Math.min(MAX_SECONDS, (performance.now() - since) / 1000) }));
    }, BAR_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [since, level]);
  return (
    <>
      <span className="wave" aria-hidden="true">
        {heard.bars.map((bar, index) => (
          <i key={index} style={{ ["--h" as string]: bar }} />
        ))}
      </span>
      <span className="tm" role="timer" aria-label={`Listening, ${clock(heard.seconds)} of ${clock(MAX_SECONDS)}`}>
        {clock(heard.seconds)}
      </span>
    </>
  );
}

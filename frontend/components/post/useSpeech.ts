"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listenMinutesLeft, speechPieces, type Speed } from "../../lib/readAloud";

/** One stretch of text spoken and marked as a whole: a paragraph for a reader, a sentence for the author. */
export type Passage = { pieces: string[]; chars: number };

export const passageOf = (text: string): Passage => ({ pieces: speechPieces(text), chars: text.length });

export type ReadAloud = {
  supported: boolean;
  playing: boolean;
  /** Passages in the text, 0 until the first play. */
  count: number;
  /** The passage being read (0-based). */
  index: number;
  minutesLeft: number;
  speed: Speed;
  toggle: () => void;
  stop: () => void;
  /** Stops for good: the next press of play starts at what is on screen. */
  close: () => void;
  skip: (delta: 1 | -1) => void;
  setSpeed: (speed: Speed) => void;
};

/**
 * Speaks a text with the browser's own voices, one passage at a time. `collect` is called at each play, so what is read is what
 * is on screen, and may say which passage to start from; `show` marks the passage being read, or none. Pausing stops the voice
 * and resumes from the start of that passage: the engine's own pause is unreliable across browsers. Speech starts only from a
 * press (iOS refuses otherwise) and ends when the page does.
 */
export function useSpeech({ collect, show }: { collect: () => { passages: Passage[]; startAt?: number } | null; show: (index: number | null) => void }): ReadAloud {
  const [supported, setSupported] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState(0);
  const [speed, setSpeedState] = useState<Speed>(1);
  // In state as well as in a ref: the panel renders from it, and a late `end` event reads the newest.
  const [passages, setPassages] = useState<Passage[]>([]);
  const current = useRef<Passage[]>([]);
  // Bumped on every start and stop so a cancelled utterance's late `end` event is ignored.
  const run = useRef(0);

  useEffect(() => setSupported("speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined"), []);

  const stop = useCallback(() => {
    run.current += 1;
    window.speechSynthesis?.cancel();
    setPlaying(false);
    show(null);
  }, [show]);

  const close = useCallback(() => {
    stop();
    current.current = [];
    setPassages([]);
    setIndex(0);
  }, [stop]);

  const speakFrom = useCallback(
    (start: number, rate: Speed) => {
      const synth = window.speechSynthesis;
      run.current += 1;
      const mine = run.current;
      synth.cancel();
      if (start >= current.current.length) {
        setPlaying(false);
        show(null);
        setIndex(0);
        return;
      }
      setIndex(start);
      setPlaying(true);
      show(start);
      const { pieces } = current.current[start];
      pieces.forEach((piece, i) => {
        const utterance = new SpeechSynthesisUtterance(piece);
        utterance.rate = rate;
        utterance.lang = document.documentElement.lang || "en";
        if (i === pieces.length - 1) {
          utterance.onend = () => {
            if (run.current === mine) speakFrom(start + 1, rate);
          };
        }
        utterance.onerror = (event) => {
          if (run.current === mine && event.error !== "interrupted" && event.error !== "canceled") stop();
        };
        synth.speak(utterance);
      });
    },
    [stop, show],
  );

  const play = () => {
    const text = collect();
    if (!text) return;
    current.current = text.passages;
    setPassages(text.passages);
    speakFrom(text.startAt ?? (index < text.passages.length ? index : 0), speed);
  };

  useEffect(() => {
    const leave = () => stop();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [stop]);

  const minutesLeft = useMemo(() => listenMinutesLeft(passages.slice(index).reduce((sum, { chars }) => sum + chars, 0), speed), [passages, index, speed]);

  return {
    supported,
    playing,
    count: passages.length,
    index,
    minutesLeft,
    speed,
    toggle: () => (playing ? stop() : play()),
    stop,
    close,
    skip: (delta) => {
      if (passages.length > 0) speakFrom(Math.min(Math.max(index + delta, 0), passages.length - 1), speed);
    },
    setSpeed: (next) => {
      setSpeedState(next);
      if (playing) speakFrom(index, next);
    },
  };
}

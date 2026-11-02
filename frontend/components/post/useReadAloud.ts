"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motionIsReduced } from "../../lib/motion";
import { CODE_BLOCK_SPOKEN, INLINE_CODE_SPOKEN, listenMinutesLeft, speechPieces, tidySpeech, type Speed } from "../../lib/readAloud";

/** Outermost blocks only: a `p` inside an `li` is spoken with its `li`. */
const SPOKEN_BLOCKS = "p, li, h2, h3, h4, pre, figcaption";
/** Marks and chrome a voice should never read. */
const SILENT = "sup.footnote-ref, .sidenote, .footnote-backref, button, .cb-cp";
/** Notes listed under the article are skipped; the marks pointing at them are silent too. */
const NOTES_SECTION = ".footnotes";
const SAYING_CLASS = "rdl-say";

type Spoken = { element: HTMLElement; pieces: string[]; chars: number };

function spokenBlocks(root: HTMLElement): Spoken[] {
  const blocks: Spoken[] = [];
  for (const element of root.querySelectorAll<HTMLElement>(SPOKEN_BLOCKS)) {
    if (element.parentElement?.closest(SPOKEN_BLOCKS) || element.closest(NOTES_SECTION)) continue;
    let text: string;
    if (element.tagName === "PRE") {
      text = CODE_BLOCK_SPOKEN;
    } else {
      const copy = element.cloneNode(true) as HTMLElement;
      copy.querySelectorAll(SILENT).forEach((node) => node.remove());
      copy.querySelectorAll("code").forEach((node) => node.replaceWith(INLINE_CODE_SPOKEN));
      text = tidySpeech(copy.textContent ?? "");
    }
    if (text) blocks.push({ element, pieces: speechPieces(text), chars: text.length });
  }
  return blocks;
}

function keepInView(element: HTMLElement) {
  const { top, bottom } = element.getBoundingClientRect();
  const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
  if (top > header + 24 && bottom < window.innerHeight - 96) return;
  element.scrollIntoView({ block: "center", behavior: motionIsReduced() ? "auto" : "smooth" });
}

export type ReadAloud = {
  supported: boolean;
  playing: boolean;
  /** Paragraphs in the article, 0 until the first play. */
  count: number;
  /** The paragraph being read (0-based). */
  index: number;
  minutesLeft: number;
  speed: Speed;
  toggle: () => void;
  skip: (delta: 1 | -1) => void;
  setSpeed: (speed: Speed) => void;
};

/**
 * Reads the article (`.px-body`) aloud with the browser's own voices, one paragraph at a time, tinting the one
 * being read. Pausing stops the voice and resumes from the start of that paragraph: the engine's own pause is
 * unreliable across browsers. Speech starts only from a press (iOS refuses otherwise) and ends when the page does.
 */
export function useReadAloud(): ReadAloud {
  const [supported, setSupported] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState(0);
  const [speed, setSpeedState] = useState<Speed>(1);
  const blocks = useRef<Spoken[]>([]);
  // Bumped on every start and stop so a cancelled utterance's late `end` event is ignored.
  const run = useRef(0);
  // Characters per paragraph, in state because the panel renders from them.
  const [paragraphChars, setParagraphChars] = useState<number[]>([]);

  useEffect(() => setSupported("speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined"), []);

  const tint = useCallback((at: number | null) => {
    document.querySelectorAll(`.${SAYING_CLASS}`).forEach((el) => el.classList.remove(SAYING_CLASS));
    const element = at === null ? null : blocks.current[at]?.element;
    if (!element) return;
    element.classList.add(SAYING_CLASS);
    keepInView(element);
  }, []);

  const stop = useCallback(() => {
    run.current += 1;
    window.speechSynthesis?.cancel();
    setPlaying(false);
    tint(null);
  }, [tint]);

  const speakFrom = useCallback(
    (start: number, rate: Speed) => {
      const synth = window.speechSynthesis;
      run.current += 1;
      const mine = run.current;
      synth.cancel();
      if (start >= blocks.current.length) {
        setPlaying(false);
        tint(null);
        setIndex(0);
        return;
      }
      setIndex(start);
      setPlaying(true);
      tint(start);
      const { pieces } = blocks.current[start];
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
    [stop, tint],
  );

  // Collected at each play so the article read is the article on screen.
  const begin = useCallback(
    (at: number, rate: Speed) => {
      const root = document.querySelector<HTMLElement>(".px-body");
      if (!root) return;
      if (at === 0 || blocks.current.length === 0) {
        blocks.current = spokenBlocks(root);
        setParagraphChars(blocks.current.map((block) => block.chars));
      }
      speakFrom(at, rate);
    },
    [speakFrom],
  );

  useEffect(() => {
    const leave = () => stop();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [stop]);

  const minutesLeft = useMemo(
    () => listenMinutesLeft(paragraphChars.slice(index).reduce((sum, chars) => sum + chars, 0), speed),
    [paragraphChars, index, speed],
  );

  return {
    supported,
    playing,
    count: paragraphChars.length,
    index,
    minutesLeft,
    speed,
    toggle: () => (playing ? stop() : begin(index, speed)),
    skip: (delta) => {
      const target = Math.min(Math.max(index + delta, 0), Math.max(blocks.current.length - 1, 0));
      if (playing || blocks.current.length > 0) begin(target, speed);
    },
    setSpeed: (next) => {
      setSpeedState(next);
      if (playing) begin(index, next);
    },
  };
}

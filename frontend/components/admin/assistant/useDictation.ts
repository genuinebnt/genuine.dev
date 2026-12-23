"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { failureReason } from "../../../lib/admin/client";
import { MAX_SECONDS, NOTHING_HEARD, microphoneProblem, toSpeechWav, writeDown } from "../../../lib/agent/speech";

export type Dictation =
  | { phase: "idle" }
  /** The browser is asking the owner, or opening the microphone. */
  | { phase: "opening" }
  | { phase: "listening"; since: number; level: () => number }
  | { phase: "writing" }
  /** `again` is there when the recording is still at hand and can be sent once more. */
  | { phase: "failed"; reason: string; again: boolean; at: number };

/** One recording: what ends it, and what it leaves. */
type Take = { stop: () => void; discard: () => void };

/**
 * Speaking a message: records, has it written down, and hands the words to `onWords`. The recording lives in this page only,
 * and is let go once its words arrive or the owner gives up on it.
 */
export function useDictation(onWords: (words: string) => void) {
  const [state, setState] = useState<Dictation>({ phase: "idle" });
  const take = useRef<Take | null>(null);
  const kept = useRef<ArrayBuffer | null>(null);
  const sending = useRef<AbortController | null>(null);
  /** Goes up whenever what is going on is given up, so an answer that comes later is ignored. */
  const round = useRef(0);
  const tell = useRef(onWords);
  useEffect(() => {
    tell.current = onWords;
  }, [onWords]);

  const reset = useCallback(() => {
    round.current += 1;
    take.current?.discard();
    take.current = null;
    sending.current?.abort();
    sending.current = null;
    kept.current = null;
  }, []);

  const send = useCallback(async () => {
    const wav = kept.current;
    if (!wav) return;
    const mine = round.current;
    const controller = new AbortController();
    sending.current = controller;
    setState({ phase: "writing" });
    try {
      const words = await writeDown(wav, controller.signal);
      if (mine !== round.current) return;
      kept.current = null;
      if (words) tell.current(words);
      setState(words ? { phase: "idle" } : { phase: "failed", reason: NOTHING_HEARD, again: false, at: Date.now() });
    } catch (error) {
      if (mine === round.current) setState({ phase: "failed", reason: failureReason(error, "Your words could not be written down. The recording is still here."), again: true, at: Date.now() });
    }
  }, []);

  const start = useCallback(async () => {
    reset();
    const mine = round.current;
    setState({ phase: "opening" });
    // Made while the press is still being handled: Safari keeps an audio context made later silent.
    const audio = new AudioContext();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (mine !== round.current) {
        stream.getTracks().forEach((track) => track.stop());
        void audio.close();
        return;
      }
      void audio.resume();
      const meter = audio.createAnalyser();
      meter.fftSize = 512;
      audio.createMediaStreamSource(stream).connect(meter);
      const wave = new Float32Array(meter.fftSize);
      const recorder = new MediaRecorder(stream);
      const pieces: Blob[] = [];
      recorder.ondataavailable = (event) => pieces.push(event.data);
      const longest = window.setTimeout(() => recorder.stop(), MAX_SECONDS * 1000);
      let wanted = true;
      recorder.onstop = () => {
        window.clearTimeout(longest);
        stream.getTracks().forEach((track) => track.stop());
        void audio.close();
        take.current = null;
        if (!wanted) return;
        setState({ phase: "writing" });
        void toSpeechWav(new Blob(pieces, { type: recorder.mimeType })).then(
          (wav) => {
            if (mine !== round.current) return;
            kept.current = wav;
            void send();
          },
          () => mine === round.current && setState({ phase: "failed", reason: NOTHING_HEARD, again: false, at: Date.now() }),
        );
      };
      // A phone call or a pulled-out headset ends the microphone; what was said until then is still written down.
      stream.getTracks()[0]?.addEventListener("ended", () => recorder.state !== "inactive" && recorder.stop());
      const end = (keep: boolean) => {
        wanted = keep;
        if (recorder.state !== "inactive") recorder.stop();
      };
      take.current = { stop: () => end(true), discard: () => end(false) };
      recorder.start();
      setState({
        phase: "listening",
        since: performance.now(),
        level: () => {
          meter.getFloatTimeDomainData(wave);
          return Math.sqrt(wave.reduce((sum, sample) => sum + sample * sample, 0) / wave.length);
        },
      });
    } catch (error) {
      void audio.close();
      if (mine === round.current) setState({ phase: "failed", reason: microphoneProblem(error), again: false, at: Date.now() });
    }
  }, [reset, send]);

  const finish = useCallback(() => take.current?.stop(), []);

  const cancel = useCallback(() => {
    reset();
    setState({ phase: "idle" });
  }, [reset]);

  /** Says why speaking cannot begin, where the owner pressed. */
  const refuse = useCallback((reason: string) => setState({ phase: "failed", reason, again: false, at: Date.now() }), []);

  // Leaving the page lets go of the microphone.
  useEffect(() => reset, [reset]);

  return { state, start, finish, cancel, retry: send, refuse };
}

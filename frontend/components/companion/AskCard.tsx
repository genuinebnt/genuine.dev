"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import type { Heading } from "../../lib/api";
import { fetchCompanionState, type CompanionRequest } from "../../lib/companion/client";
import AnswerSlot from "../ai/AnswerSlot";
import { useCompanion } from "./useCompanion";

/**
 * A card with one question line, a few starters and the answer growing in place (board 28, M287). It is the reading companion's
 * engine, so the same switch, allowance and citations apply, and the card is not drawn at all when the companion is off.
 * `about` says what the card is for (a post, a series, a reading path); `request` turns the reader's words into the call.
 */
export default function AskCard({
  about,
  tile,
  kicker,
  placeholder,
  starters,
  request,
  headings = [],
}: {
  about: string;
  tile: string;
  kicker: string;
  placeholder: string;
  starters: string[];
  request: (text: string) => CompanionRequest;
  headings?: Heading[];
}) {
  const [ready, setReady] = useState(false);
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const id = useId();
  const { answer, ask, stop, clear, open, links } = useCompanion();
  const busy = answer.phase === "waiting" || answer.phase === "streaming";
  const send = useCallback(
    (text: string) => {
      const next = text.trim();
      if (!next || busy) return;
      setQuestion(next);
      setAsked(next);
      void ask(request(next), next);
    },
    [ask, busy, request],
  );

  useEffect(() => {
    let alive = true;
    void fetchCompanionState().then((state) => alive && setReady(state === "ready"));
    return () => {
      alive = false;
    };
  }, []);

  if (!ready) return null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    send(question);
  };
  return (
    <section className="cmp-askcard" data-tile={tile} aria-label={about}>
      <span className="k">{kicker}</span>
      <form className="f" onSubmit={submit}>
        <input {...fieldProps("chat")} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={placeholder} aria-label={about} maxLength={400} />
        <button type="submit" disabled={busy || !question.trim()}>
          Ask
        </button>
      </form>
      {answer.phase === "idle" && (
        <div className="chips">
          {starters.map((text) => (
            <button key={text} type="button" className="chip" onClick={() => send(text)}>
              {text}
            </button>
          ))}
        </div>
      )}
      <AnswerSlot id={id} about={about} question={asked} answer={answer} headings={headings} links={links} tone="acc" follow={send} stop={stop} clear={clear} openWith={open} />
    </section>
  );
}

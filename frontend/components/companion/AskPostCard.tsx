"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Heading } from "../../lib/api";
import { fetchCompanionState } from "../../lib/companion/client";
import AnswerView from "./AnswerView";
import { useCompanion } from "./useCompanion";

/** Two questions worth asking of any post, offered as chips so a reader who does not know what to type can start. */
const STARTERS = ["What is the main idea?", "What should I read next?"];

/**
 * "Ask this post" at the end of a post (board 28, M287): a one-line question, two starters, and the answer growing in the card
 * where it was asked. It is the reading companion's engine, so the same switch, allowance and citations apply, and the card is
 * not drawn at all when the companion is off.
 */
export default function AskPostCard({ slug, headings }: { slug: string; headings: Heading[] }) {
  const [ready, setReady] = useState(false);
  const [question, setQuestion] = useState("");
  const { answer, ask, stop, clear } = useCompanion();

  useEffect(() => {
    let alive = true;
    void fetchCompanionState().then((state) => alive && setReady(state === "ready"));
    return () => {
      alive = false;
    };
  }, []);

  if (!ready) return null;
  const busy = answer.phase === "waiting" || answer.phase === "streaming";
  const send = (text: string) => {
    const asked = text.trim();
    if (!asked || busy) return;
    setQuestion(asked);
    void ask({ slug, task: "ask", question: asked }, asked);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    send(question);
  };
  return (
    <section className="cmp-askcard" data-tile="ask-post" aria-label="Ask this post">
      <span className="k">✦ Ask this post</span>
      <form className="f" onSubmit={submit}>
        <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask a question about this post…" aria-label="Your question about this post" maxLength={400} />
        <button type="submit" disabled={busy || !question.trim()}>
          Ask
        </button>
      </form>
      {answer.phase === "idle" && (
        <div className="chips">
          {STARTERS.map((text) => (
            <button key={text} type="button" className="chip" onClick={() => send(text)}>
              {text}
            </button>
          ))}
        </div>
      )}
      <AnswerView answer={answer} headings={headings} onStop={stop} onClear={clear} />
    </section>
  );
}

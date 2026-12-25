"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Heading } from "../../lib/api";
import type { LinkPolicy } from "../../lib/agent/answer";
import { ago } from "../../lib/agent/time";
import { isShortAnswer, metaLine, previewParts } from "../../lib/ai/answerPreview";
import { openAnswer, publishAnswer, withdrawAnswer } from "../../lib/ai/answerPanel";
import type { AnswerState } from "../../lib/companion/answer";
import { warmRenderer } from "../../lib/editor/renderWasm";
import RichAnswer from "./RichAnswer";
import ErrorNote from "../ui/ErrorNote";

/** Why an answer is not coming, in words for the person who asked. */
function refusal(answer: Extract<AnswerState, { phase: "failed" }>): string | null {
  if (answer.partial || answer.reason === "failed") return null;
  if (answer.reason === "paused") return "This month's AI budget is used up. The rest of the companion still works, and the AI is back next month.";
  if (answer.reason === "limited") return answer.message;
  return "The AI companion is switched off.";
}

/**
 * What stands under a question that was asked (board 39, M417 to M425): the answer as a two-line preview with a fade, a mono meta
 * line and one Open button, so a rail card, a post footer and a phone all keep their height. An answer short enough to fit stays whole
 * with no Open (M418). Open is live from the first token, and the panel never opens by itself (M423).
 *
 * The card keeps the answer; the panel (`AnswerDrawer`) draws it from the store this publishes to. A card whose answer lives
 * elsewhere passes `openWith`, which Open calls instead: the owner's assistant shows the conversation, also one that stopped to ask
 * for something.
 */
export default function AnswerSlot({
  id,
  about,
  question,
  answer,
  headings = [],
  links,
  tone,
  follow,
  stop,
  clear,
  openWith,
}: {
  id: string;
  about: string;
  question: string;
  answer: AnswerState;
  headings?: Heading[];
  links: LinkPolicy;
  tone: "acc" | "vio";
  follow: (text: string) => void;
  stop: () => void;
  clear: () => void;
  openWith?: () => void;
}) {
  const open = useRef<HTMLButtonElement>(null);
  const [answeredAt, setAnsweredAt] = useState<string | null>(null);

  useEffect(() => {
    publishAnswer({ id, about, question, answer, headings, links, tone, follow, stop });
  }, [id, about, question, answer, headings, links, tone, follow, stop]);
  useEffect(() => () => withdrawAnswer(id), [id]);

  // Fetched as soon as a question is asked, while the model is still thinking; a reader who never asks downloads nothing.
  const asked = answer.phase !== "idle";
  useEffect(() => {
    if (asked) warmRenderer();
  }, [asked]);

  const finished = answer.phase === "done" || (answer.phase === "failed" && Boolean(answer.partial));
  useEffect(() => {
    setAnsweredAt(finished ? new Date().toISOString() : null);
  }, [finished]);

  const text = answer.phase === "streaming" || answer.phase === "done" ? answer.text : answer.phase === "failed" ? answer.partial : "";
  const parts = useMemo(() => previewParts(text), [text]);
  const short = useMemo(() => isShortAnswer(text), [text]);
  if (answer.phase === "idle") return null;

  const notice = answer.phase === "failed" ? refusal(answer) : null;
  if (notice) {
    return (
      <p className="ans-note" role="status">
        {notice}
      </p>
    );
  }

  const busy = answer.phase === "waiting" || answer.phase === "streaming";
  const label = answer.phase === "failed" ? "Answer" : answer.label;
  const show = () => (openWith ? openWith() : openAnswer(id, open.current));

  return (
    <div className={`ans-slot tone-${tone}`} aria-live="polite" aria-busy={busy}>
      <div className="ans-h">
        <span className="k-lab">{label}</span>
        <button type="button" className="ans-link" onClick={busy ? stop : clear}>
          {busy ? "stop" : "clear"}
        </button>
      </div>
      {answer.phase === "waiting" && (
        <span className="ans-dots" role="status" aria-label="Thinking">
          <i />
          <i />
          <i />
        </span>
      )}
      {text && short && !busy ? (
        <div className="ans-whole">
          <RichAnswer text={text} streaming={false} links={links} headings={headings} />
          <button type="button" ref={open} className="ans-link" onClick={show}>
            Ask a follow-up
          </button>
        </div>
      ) : (
        text && (
          <>
            <p className={`ans-pv${busy ? " streaming" : ""}`}>
              {parts.map((part, index) =>
                "chip" in part ? (
                  <span key={index} className="ans-chip">
                    {part.chip}
                  </span>
                ) : (
                  <span key={index}>{part.text} </span>
                ),
              )}
            </p>
            <div className="ans-mt">
              <span>{busy ? "Writing…" : `${metaLine(text)}${answeredAt ? ` · ${ago(answeredAt)}` : ""}`}</span>
              <button type="button" ref={open} className="ans-open" onClick={show} aria-label={`Open the answer to ${question}`}>
                Open
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 3.5h6.5V10M12.5 3.5 4 12" />
                </svg>
              </button>
            </div>
          </>
        )
      )}
      {answer.phase === "failed" && (
        <ErrorNote>
          {answer.message}
          {!text && openWith && (
            <>
              {" "}
              <button type="button" className="ans-link" onClick={openWith}>
                Open the conversation
              </button>
            </>
          )}
        </ErrorNote>
      )}
    </div>
  );
}

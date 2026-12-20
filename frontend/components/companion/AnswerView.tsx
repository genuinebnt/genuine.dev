"use client";

import Link from "next/link";
import type { Heading } from "../../lib/api";
import { answerParts, type AnswerState } from "../../lib/companion/answer";

/** What stands where the answer will be: the waiting dots, the streamed text, or the reason there is none. */
export default function AnswerView({ answer, headings, onStop, onClear }: { answer: AnswerState; headings: Heading[]; onStop: () => void; onClear: () => void }) {
  if (answer.phase === "idle") return null;
  if (answer.phase === "failed" && answer.reason !== "failed" && !answer.partial) {
    return (
      <p className="cmp-note" role="status">
        {answer.reason === "paused"
          ? "This month's AI budget is used up. The rest of the companion still works, and the AI is back next month."
          : answer.reason === "limited"
            ? answer.message
            : "The AI companion is switched off."}
      </p>
    );
  }
  const text = answer.phase === "waiting" ? "" : answer.phase === "failed" ? answer.partial : answer.text;
  const busy = answer.phase === "waiting" || answer.phase === "streaming";
  const label = answer.phase === "failed" ? "Answer" : answer.label;
  return (
    <div className="cmp-answer" aria-live="polite" aria-busy={busy}>
      <div className="cmp-answer-h">
        <span className="k-lab">{label}</span>
        {busy ? (
          <button type="button" className="cmp-link" onClick={onStop}>
            stop
          </button>
        ) : (
          <button type="button" className="cmp-link" onClick={onClear}>
            clear
          </button>
        )}
      </div>
      {answer.phase === "waiting" && (
        <span className="cmp-dots" role="status" aria-label="Thinking">
          <i />
          <i />
          <i />
        </span>
      )}
      {text && (
        <p className="cmp-text">
          {answerParts(text, headings).map((part, i) =>
            "cite" in part ? (
              <a key={i} className="cmp-cite" href={`#${part.id}`}>
                § {part.cite}
              </a>
            ) : "link" in part ? (
              <Link key={i} className="cmp-cite" href={part.href}>
                {part.link}
              </Link>
            ) : (
              <span key={i}>{part.text}</span>
            ),
          )}
          {answer.phase === "streaming" && <span className="cmp-caret" aria-hidden />}
        </p>
      )}
      {answer.phase === "failed" && (
        <p className="cmp-err" role="alert">
          {answer.message}
        </p>
      )}
    </div>
  );
}

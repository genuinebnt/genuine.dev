"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { closeAnswer, useAnswerPanel, type PanelSession } from "../../lib/ai/answerPanel";
import { metaLine } from "../../lib/ai/answerPreview";
import { fieldProps } from "../../lib/fieldKinds";
import { usePhone } from "../../lib/phone";
import Sheet from "../ui/Sheet";
import RichAnswer from "./RichAnswer";

const SPARK = "M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z";

function answerText(session: PanelSession): string {
  const { answer } = session;
  return answer.phase === "streaming" || answer.phase === "done" ? answer.text : answer.phase === "failed" ? answer.partial : "";
}

/** The question, the answer and the follow-up field: the body both the docked drawer and the phone's sheet hold. */
function Body({ session, onClose }: { session: PanelSession; onClose: () => void }) {
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const { answer } = session;
  const body = answerText(session);
  const busy = answer.phase === "waiting" || answer.phase === "streaming";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const asked = text.trim();
    if (!asked || busy) return;
    session.follow(asked);
    setText("");
  };
  const copy = () => {
    void navigator.clipboard?.writeText(body).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    });
  };

  return (
    <>
      <div className="ans-bd">
        <p className="ans-me">{session.question}</p>
        <div className="ans-box" aria-live="polite" aria-busy={busy}>
          {answer.phase === "waiting" && (
            <span className="ans-dots" role="status" aria-label="Thinking">
              <i />
              <i />
              <i />
            </span>
          )}
          {body && <RichAnswer text={body} streaming={answer.phase === "streaming"} links={session.links} headings={session.headings} />}
          {answer.phase === "failed" && (
            <p className="ans-err" role="alert">
              {answer.message}
            </p>
          )}
          <div className="ans-cap">
            <span>{busy ? "Writing…" : body ? metaLine(body) : ""}</span>
            <span className="r">
              {busy ? (
                <button type="button" className="ans-link" onClick={session.stop}>
                  Stop
                </button>
              ) : (
                body && (
                  <button type="button" className="ans-link" onClick={copy}>
                    {copied ? "Copied" : "Copy"}
                  </button>
                )
              )}
              <button type="button" className="ans-link" onClick={onClose}>
                Close
              </button>
            </span>
          </div>
        </div>
      </div>
      <form className="ans-ft" onSubmit={submit}>
        <div className="ans-in">
          <input {...fieldProps("chat")} value={text} onChange={(event) => setText(event.target.value)} placeholder="Ask another question…" aria-label="Ask a follow-up question" maxLength={400} />
          <button type="submit" disabled={busy || !text.trim()}>
            Ask
          </button>
        </div>
      </form>
    </>
  );
}

/**
 * The panel an answer opens in when its card is too small (board 39, M420 to M425), for every Ask that has no assistant to open: the
 * reader's, and the owner's when the assistant is off. Beside the page from 1400 px (the page makes room, like the assistant dock),
 * over its edge with a shadow below that, and on a phone the shared sheet. It never opens by
 * itself; Esc or × closes it and gives the focus back to the card's Open.
 */
export default function AnswerDrawer() {
  const { open, session } = useAnswerPanel();
  const phone = usePhone();
  const panel = useRef<HTMLElement>(null);
  const showing = open && session !== null;

  useEffect(() => {
    if (!showing || phone) return;
    document.documentElement.dataset.ansPanel = "open";
    return () => {
      delete document.documentElement.dataset.ansPanel;
    };
  }, [showing, phone]);

  useEffect(() => {
    if (!showing || phone) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAnswer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showing, phone]);

  // The panel is a place to read: the cursor goes in on a desktop, never on a phone, where the keyboard would cover the answer.
  useEffect(() => {
    if (showing && !phone) panel.current?.querySelector<HTMLElement>(".ans-x")?.focus({ preventScroll: true });
  }, [showing, phone]);

  if (phone) {
    return (
      <Sheet
        open={showing}
        onClose={closeAnswer}
        title="Answer"
        aside={session && <span className="ans-about">{session.about}</span>}
        className={`ans-sheet tone-${session?.tone ?? "acc"}`}
      >
        {session && <Body session={session} onClose={closeAnswer} />}
      </Sheet>
    );
  }
  if (!showing || !session) return null;
  return (
    <aside ref={panel} className={`ans-dk tone-${session.tone}`} aria-label="Answer">
      <div className="ans-ph">
        <svg className="ans-sp" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d={SPARK} />
        </svg>
        <b>Answer</b>
        <span className="ans-about">{session.about}</span>
        <button type="button" className="ans-x" aria-label="Close the answer" onClick={closeAnswer}>
          ×
        </button>
      </div>
      <Body session={session} onClose={closeAnswer} />
    </aside>
  );
}

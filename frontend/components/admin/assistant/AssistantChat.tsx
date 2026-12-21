"use client";

import { areaProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { RunView } from "../../../lib/agent/reducer";
import { useAssistantThread } from "./AssistantProvider";
import { describeCall } from "../../../lib/agent/memory";
import ThreadList from "./ThreadList";
import RichAnswer from "../../ai/RichAnswer";
import { KeyHint } from "../../KeyHint";
import Changes from "./Changes";
import SetupCard from "./SetupCard";
import type { Turn } from "./useAssistant";

const STARTERS = [
  { title: "What did I publish recently?", body: "Lists your latest posts", prompt: "What are my five most recent published posts?" },
  { title: "Find a post about…", body: "Searches your published writing", prompt: "Do I have a post about " },
];

function Spark({ size = 16 }: { size?: number }) {
  return (
    <span className="ai-spark" style={{ width: size, height: size }}>
      <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
      </svg>
    </span>
  );
}

function cents(micros: number): string {
  const value = micros / 10_000;
  return value < 0.1 && micros > 0 ? "<0.1 ¢" : `${value.toFixed(value < 10 ? 1 : 0)} ¢`;
}

function RunLine({ view }: { view: RunView }) {
  if (view.status === "streaming") {
    return (
      <div className="ag-run" style={{ margin: 0 }}>
        <div className="rh">
          <b>Working</b>
        </div>
      </div>
    );
  }
  if (!view.run) return null;
  const steps = view.run.steps;
  return (
    <div className="ag-run" style={{ margin: 0 }}>
      <div className="rh">
        <b>{steps} {steps === 1 ? "step" : "steps"}</b>
        <span className="sp" />
        <span>{cents(view.run.usage.cost_micros)}</span>
      </div>
    </div>
  );
}

const ENDINGS: Partial<Record<RunView["status"], string>> = {
  stopped: "Stopped.",
  paused: "Paused: this month's AI spend reached the cap in Settings → AI.",
};

function Bot({ turn, onRetry, onDecide }: { turn: Extract<Turn, { role: "bot" }>; onRetry: () => void; onDecide: (call: string, approve: boolean) => void }) {
  const { view } = turn;
  return (
    <div className="bot">
      <span className="av">
        <Spark />
      </span>
      <div className="tx">
        <RunLine view={view} />
        {view.text && <RichAnswer text={view.text} streaming={view.status === "streaming"} />}
        {!view.text && view.status === "streaming" && (
          <p>
            <span className="caret" />
          </p>
        )}
        {view.pending
          .filter((item) => item.kind === "owner")
          .map((item) => {
            const said = describeCall(item.call);
            return (
              <div className="ag-prop" key={item.call.id}>
                <div className="ph">
                  <span className="tp" style={{ ["--c" as string]: "var(--vio)" }}>{said.title}</span>
                  <span className="sp" />
                  <span>{item.call.tool}</span>
                </div>
                {said.detail && item.call.tool !== said.detail && <p className="quote">{said.detail}</p>}
                {said.diff && (
                  <p className="quote" aria-label="The change">
                    {said.diff.map((part, index) =>
                      part.op === "keep" ? (
                        <span key={index}>{part.text}</span>
                      ) : (
                        <span key={index} className={part.op === "del" ? "ai-del" : "ai-ins"}>
                          {part.text}
                        </span>
                      ),
                    )}
                  </p>
                )}
                <div className="ag-tw">
                  <button className="k-btn xs go" type="button" onClick={() => onDecide(item.call.id, true)}>{said.allow}</button>
                  <button className="k-btn xs" type="button" onClick={() => onDecide(item.call.id, false)}>{said.refuse}</button>
                </div>
              </div>
            );
          })}
        {view.denied.length > 0 && (
          <p className="ag-cnt">Couldn&apos;t use: {view.denied.map((item) => item.call.tool).join(", ")}</p>
        )}
        {view.runId && view.status !== "streaming" && <Changes run={view.runId} />}
        {ENDINGS[view.status] && <p className="ag-cnt">{ENDINGS[view.status]}</p>}
        {view.status === "failed" && (
          <div className="err">
            {view.error ?? "Something went wrong."}
            <button className="k-btn xs" type="button" onClick={onRetry}>Retry</button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * The transcript and the composer of the one assistant thread, shared by the Assistant page and the docked panel. `header`
 * is the page's title bar; the panel brings its own and passes none.
 */
export default function AssistantChat({ header, autoFocus = false }: { header?: ReactNode; autoFocus?: boolean }) {
  const { turns, busy, send, stop, decide, historyOpen } = useAssistantThread();
  const [draft, setDraft] = useState("");
  const feed = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [away, setAway] = useState(false);

  useEffect(() => {
    const el = feed.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [turns]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && busy) stop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, stop]);

  const submit = (text: string) => {
    if (!text.trim() || busy) return;
    setDraft("");
    stick.current = true;
    setAway(false);
    void send(text);
  };

  return (
    <div className={`ag-cb${header ? "" : " bare"}${historyOpen ? " hist" : ""}`}>
      {header}
      {historyOpen && <ThreadList />}
        <div
          className="fd"
          ref={feed}
          role="log"
          aria-live="polite"
          aria-busy={busy}
          aria-label="Conversation"
          onScroll={(event) => {
            const el = event.currentTarget;
            const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
            stick.current = atEnd;
            setAway(!atEnd);
          }}
        >
          {turns.length === 0 ? (
            <>
              <div className="wel">
                <Spark size={34} />
                <h4>What are you working on?</h4>
                <p>Ask about your published posts. Nothing is sent anywhere until you send a message.</p>
              </div>
              <SetupCard />
              <div className="sug">
                {STARTERS.map((starter) => (
                  <button
                    key={starter.title}
                    type="button"
                    onClick={() => (starter.prompt.endsWith(" ") ? setDraft(starter.prompt) : submit(starter.prompt))}
                  >
                    <b>{starter.title}</b>
                    {starter.body}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="col">
              {turns.map((turn) =>
                turn.role === "me" ? (
                  <div className="me" key={turn.id}>{turn.text}</div>
                ) : (
                  <Bot key={turn.id} turn={turn} onRetry={() => submit(turn.prompt)} onDecide={(call, approve) => decide(turn.id, call, approve)} />
                ),
              )}
            </div>
          )}
          {away && (
            <button
              className="jump"
              type="button"
              onClick={() => {
                const el = feed.current;
                if (el) el.scrollTop = el.scrollHeight;
              }}
            >
              ↓ Latest
            </button>
          )}
        </div>
        <div className="cmp">
          <div className="box">
            <textarea {...areaProps("chat")}
              aria-label="Message"
              autoFocus={autoFocus}
              placeholder="Message the assistant"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  submit(draft);
                }
              }}
            />
            <div className="tb">
              <span className="sp" />
              <KeyHint as="span">{busy ? "esc stops" : "⌘↵ send"}</KeyHint>
              {busy ? (
                <button className="send stop" type="button" aria-label="Stop" onClick={stop}>
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                    <rect x="1.5" y="1.5" width="9" height="9" rx="2" />
                  </svg>
                </button>
              ) : (
                <button className="send" type="button" aria-label="Send" disabled={!draft.trim()} onClick={() => submit(draft)}>
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
                  </svg>
                </button>
              )}
            </div>
          </div>
          <div className="fine">It can be wrong, and it never publishes. You press the last button.</div>
        </div>
    </div>
  );
}

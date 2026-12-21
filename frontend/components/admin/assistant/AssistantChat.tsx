"use client";

import { areaProps } from "@/lib/fieldKinds";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useViewport } from "../../../hooks/useViewport";
import { useAssistantThread } from "./AssistantProvider";
import { describeCall } from "../../../lib/agent/memory";
import { separatorLabel, startsNewStretch } from "../../../lib/agent/chatText";
import { listThreads, type ThreadSummary } from "../../../lib/agent/threads";
import ThreadList from "./ThreadList";
import RichAnswer from "../../ai/RichAnswer";
import { KeyHint } from "../../KeyHint";
import Changes from "./Changes";
import SetupCard from "./SetupCard";
import RoutineButtons from "./RoutineButtons";
import RunLine from "./RunLine";
import type { Turn } from "./useAssistant";

/** Wide enough for the history to sit beside the chat instead of over it; matches the rule at the end of _assistant.scss. */
export const HISTORY_BESIDE_MIN = 900;
const DRAFT_KEY = "genuine:assistant.draft";
const COMPOSER_MAX_HEIGHT = 200;

/** A prompt ending in a space is only started for the owner to finish; any other is sent at once. */
const STARTERS = [
  { title: "What did I publish recently?", body: "Lists your latest posts", prompt: "What are my five most recent published posts?" },
  { title: "Find a post about…", body: "Searches your published writing", prompt: "Do I have a post about " },
  { title: "Find posts to link", body: "Related posts from your own writing", prompt: "Which of my posts are related to " },
  { title: "Recap a post", body: "A short summary of one of your posts", prompt: "Summarise my post " },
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

const ENDINGS: Partial<Record<Extract<Turn, { role: "bot" }>["view"]["status"], string>> = {
  stopped: "Stopped.",
  paused: "Paused: this month's AI spend reached the cap in Settings → AI.",
};

type BotTurn = Extract<Turn, { role: "bot" }>;

/** Copy, Regenerate and Edit under a finished answer (board 30). Regenerate and Edit belong to the last answer only. */
function Acts({ turn, last, busy, onRegenerate, onEdit }: { turn: BotTurn; last: boolean; busy: boolean; onRegenerate: () => void; onEdit: () => void }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = () => {
    void navigator.clipboard.writeText(turn.view.text).then(() => {
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    });
  };
  return (
    <div className="acts">
      <button className="k-btn xs ghost" type="button" onClick={copy}>
        {copied ? "Copied" : "Copy"}
      </button>
      {last && (
        <>
          <button className="k-btn xs ghost" type="button" disabled={busy} onClick={onRegenerate}>
            Regenerate
          </button>
          <button className="k-btn xs ghost" type="button" disabled={busy} onClick={onEdit}>
            Edit and resend
          </button>
        </>
      )}
    </div>
  );
}

/** Grey lines in the shape of an answer, shown when a run has said nothing yet (AGENT-PLAN §53, after the first 0.3 s). */
function Waiting() {
  return (
    <div className="skel" aria-hidden="true">
      <span style={{ ["--w" as string]: "92%" }} />
      <span style={{ ["--w" as string]: "78%" }} />
      <span style={{ ["--w" as string]: "56%" }} />
    </div>
  );
}

function Bot({
  turn,
  last,
  busy,
  onRetry,
  onEdit,
  onDecide,
}: {
  turn: BotTurn;
  last: boolean;
  busy: boolean;
  onRetry: () => void;
  onEdit: () => void;
  onDecide: (call: string, approve: boolean) => void;
}) {
  const { view } = turn;
  const streaming = view.status === "streaming";
  return (
    <div className={`bot${streaming ? " working" : ""}`}>
      <span className="av">
        <Spark />
      </span>
      <div className="tx">
        <RunLine view={view} askedAt={turn.at} />
        {view.text && <RichAnswer text={view.text} streaming={streaming} />}
        {!view.text && streaming && view.steps.length === 0 && <Waiting />}
        {!view.text && streaming && view.steps.length > 0 && (
          <p className="dots" aria-hidden="true">
            <i />
            <i />
            <i />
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
        {view.runId && !streaming && <Changes run={view.runId} />}
        {ENDINGS[view.status] && <p className="ag-cnt">{ENDINGS[view.status]}</p>}
        {view.status === "failed" && (
          <div className="err">
            {view.error ?? "Something went wrong."}
            <button className="k-btn xs" type="button" onClick={onRetry}>Retry</button>
          </div>
        )}
        {view.text && !streaming && <Acts turn={turn} last={last} busy={busy} onRegenerate={onRetry} onEdit={onEdit} />}
      </div>
    </div>
  );
}

/** The three conversations last worked on, offered under the starters of an empty chat (board 30, "Recent"). */
function Recent({ open }: { open: (id: string) => void }) {
  const [rows, setRows] = useState<ThreadSummary[]>([]);
  const { busy, listVersion } = useAssistantThread();
  useEffect(() => {
    const controller = new AbortController();
    listThreads("", false, controller.signal)
      .then((found) => setRows(found.slice(0, 3)))
      .catch(() => undefined);
    return () => controller.abort();
  }, [listVersion]);
  if (rows.length === 0) return null;
  return (
    <div className="rec" style={{ ["--i" as string]: 7 }}>
      <span className="ag-cnt">Recent</span>
      {rows.map((row) => (
        <button key={row.id} type="button" disabled={busy} onClick={() => open(row.id)}>
          <span>{row.pinned ? `Pinned: ${row.title}` : row.title}</span>
          <span>{row.pinned ? "pinned" : `${row.turns} ${row.turns === 1 ? "turn" : "turns"}`}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * The transcript and the composer of the one assistant thread, shared by the Assistant page and the docked panel. `header`
 * is the page's title bar; the panel brings its own and passes none.
 */
export default function AssistantChat({ header, autoFocus = false }: { header?: ReactNode; autoFocus?: boolean }) {
  const { turns, busy, send, stop, decide, historyOpen, openThread } = useAssistantThread();
  const { width } = useViewport();
  const [draft, setDraft] = useState("");
  /** What the owner sent while a run was going: it goes once that run ends, and can be taken back until then. */
  const [queued, setQueued] = useState<string | null>(null);
  const feed = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  /** When the owner last wheeled, touched or keyed the feed: only a scroll right after that means "let me read", not growth. */
  const lastHandled = useRef(0);
  const [away, setAway] = useState(false);
  const firstTurn = turns[0]?.id;
  const empty = turns.length === 0;

  const scrollToEnd = useCallback((smooth = false) => {
    const el = feed.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "instant" });
  }, []);

  // Another conversation opens at its end.
  useLayoutEffect(() => {
    stick.current = true;
    setAway(false);
    scrollToEnd();
  }, [firstTurn, scrollToEnd]);

  // Follow the text while it grows, and when a code block or diagram finishes drawing under it, unless the owner scrolled up to read.
  useEffect(() => {
    const el = column.current;
    if (!el) return;
    const follow = new ResizeObserver(() => {
      if (stick.current) scrollToEnd();
    });
    follow.observe(el);
    return () => follow.disconnect();
  }, [scrollToEnd, empty]);

  useEffect(() => {
    if (stick.current) scrollToEnd();
  }, [turns, scrollToEnd]);

  // The unsent message survives a reload or leaving the page.
  useEffect(() => {
    setDraft(window.sessionStorage.getItem(DRAFT_KEY) ?? "");
  }, []);
  useEffect(() => {
    if (draft) window.sessionStorage.setItem(DRAFT_KEY, draft);
    else window.sessionStorage.removeItem(DRAFT_KEY);
  }, [draft]);

  useLayoutEffect(() => {
    const box = composer.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(Math.max(box.scrollHeight, 44), COMPOSER_MAX_HEIGHT)}px`;
  }, [draft]);

  const submit = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      if (busy) {
        setQueued(text);
        setDraft("");
        return;
      }
      setDraft("");
      stick.current = true;
      setAway(false);
      void send(text);
      requestAnimationFrame(() => scrollToEnd(true));
    },
    [busy, send, scrollToEnd],
  );

  useEffect(() => {
    if (busy || queued === null) return;
    const next = queued;
    setQueued(null);
    submit(next);
  }, [busy, queued, submit]);

  // Stopping is a decision about the run, not about what was waiting behind it: that comes back to the composer.
  const halt = useCallback(() => {
    if (queued !== null) {
      setDraft(queued);
      setQueued(null);
    }
    stop();
  }, [queued, stop]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && busy) halt();
      const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName));
      if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        composer.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, halt]);

  const beside = Boolean(header) && width >= HISTORY_BESIDE_MIN;
  const lastBot = turns.findLast((turn) => turn.role === "bot");
  const lastAsked = turns.findLast((turn) => turn.role === "me");
  const editLast = () => {
    if (lastAsked?.role !== "me") return;
    setDraft(lastAsked.text);
    composer.current?.focus();
  };
  const now = new Date();
  let previousAt: number | undefined;

  return (
    <div className={`ag-cb${header ? "" : " bare"}${historyOpen ? " hist" : ""}`}>
      {header}
      {historyOpen && <ThreadList beside={beside} />}
        <div
          className="fd"
          ref={feed}
          role="log"
          aria-live="polite"
          aria-busy={busy}
          aria-label="Conversation"
          onWheel={() => (lastHandled.current = performance.now())}
          onTouchMove={() => (lastHandled.current = performance.now())}
          onKeyDown={() => (lastHandled.current = performance.now())}
          onScroll={(event) => {
            const el = event.currentTarget;
            const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
            // A scroll the page caused itself (the answer growing, a block finishing its drawing) must not let go of the end.
            if (atEnd || performance.now() - lastHandled.current < 300) stick.current = atEnd;
            setAway(!stick.current);
          }}
        >
          {empty ? (
            <>
              <div className="wel">
                <Spark size={34} />
                <h4>What are you working on?</h4>
                <p>Ask about your published posts. Nothing is sent anywhere until you send a message.</p>
              </div>
              <SetupCard />
              <div className="sug">
                {STARTERS.map((starter, index) => (
                  <button
                    key={starter.title}
                    type="button"
                    style={{ ["--i" as string]: index + 3 }}
                    onClick={() => {
                      if (starter.prompt.endsWith(" ")) {
                        setDraft(starter.prompt);
                        composer.current?.focus();
                      } else submit(starter.prompt);
                    }}
                  >
                    <b>{starter.title}</b>
                    {starter.body}
                  </button>
                ))}
              </div>
              <RoutineButtons />
              {!historyOpen && <Recent open={(id) => void openThread(id).catch(() => undefined)} />}
            </>
          ) : (
            <div className="col" ref={column}>
              {turns.map((turn) => {
                const separator = startsNewStretch(previousAt, turn.at) && turn.role === "me" ? separatorLabel(turn.at, now) : null;
                if (turn.role === "me") previousAt = turn.at;
                return (
                  <Fragment key={turn.id}>
                    {separator && <span className="day">{separator}</span>}
                    {turn.role === "me" ? (
                      <div className="me">{turn.text}</div>
                    ) : (
                      <Bot
                        turn={turn}
                        last={turn === lastBot}
                        busy={busy}
                        onRetry={() => submit(turn.prompt)}
                        onEdit={editLast}
                        onDecide={(call, approve) => decide(turn.id, call, approve)}
                      />
                    )}
                  </Fragment>
                );
              })}
            </div>
          )}
          {away && (
            <button className="jump" type="button" onClick={() => scrollToEnd(true)}>
              ↓ Latest
            </button>
          )}
        </div>
        <div className="cmp">
          <div className="box">
            {queued !== null && (
              <div className="att" role="status">
                <span className="tp" style={{ ["--c" as string]: "var(--warn)" }}>queued</span>
                <span className="q">“{queued}”</span>
                <button className="k-btn xs ghost" type="button" onClick={() => {
                  setDraft(queued);
                  setQueued(null);
                }}>
                  Cancel
                </button>
              </div>
            )}
            <textarea {...areaProps("chat")}
              ref={composer}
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
                // Up in an empty composer brings back the last question, as a terminal does.
                if (event.key === "ArrowUp" && !draft && lastAsked?.role === "me") {
                  event.preventDefault();
                  setDraft(lastAsked.text);
                }
              }}
            />
            <div className="tb">
              <span className="sp" />
              <KeyHint as="span">{busy ? (draft.trim() ? "⌘↵ queues · esc stops" : "esc stops") : "⌘↵ send"}</KeyHint>
              {busy ? (
                <button className="send stop" type="button" aria-label="Stop" onClick={halt}>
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

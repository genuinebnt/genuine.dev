"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useViewport } from "../../../hooks/useViewport";
import { useAssistantThread } from "./AssistantProvider";
import { describeCall } from "../../../lib/agent/memory";
import { changeStamp, isGoing, mayHaveChanged, waitingForOwner } from "../../../lib/agent/reducer";
import { separatorLabel, startsNewStretch } from "../../../lib/agent/chatText";
import { Spark } from "./icons";
import { useRecentThreads } from "./useRecentThreads";
import History from "./History";
import RichAnswer from "../../ai/RichAnswer";
import AnswerAll from "./AnswerAll";
import Changes from "./Changes";
import { NOT_SENT } from "./ProposalCard";
import RefusedNote from "../../ui/RefusedNote";
import SetupCard from "./SetupCard";
import RoutineButtons from "./RoutineButtons";
import AnswerActions from "./AnswerActions";
import Composer, { type ComposerHandle } from "./Composer";
import RunLine from "./RunLine";
import OpenFindings from "./OpenFindings";
import { useDiagramGate } from "./useDiagramGate";
import PartialCard from "./PartialCard";
import PlanCard from "./PlanCard";
import Notice, { type Steps } from "./Notice";
import PanelBanner from "./PanelBanner";
import { say } from "../../../lib/agent/messages";
import DraftingCard from "./drafting/DraftingCard";
import { useDraftingJobs } from "./drafting/useDraftingJobs";
import { useHandedRequest } from "./useHandedRequest";
import { showToast } from "../../../lib/toast";
import type { Turn } from "./useAssistant";

/** Wide enough for the history to sit beside the chat instead of over it; matches the rule at the end of _assistant.scss. */
export const HISTORY_BESIDE_MIN = 900;

/** A prompt ending in a space is only started for the owner to finish; any other is sent at once. */
const STARTERS = [
  { title: "What did I publish recently?", body: "Lists your latest posts", prompt: "What are my five most recent published posts?" },
  { title: "Find a post about…", body: "Searches your published writing", prompt: "Do I have a post about " },
  { title: "Find posts to link", body: "Related posts from your own writing", prompt: "Which of my posts are related to " },
  { title: "Recap a post", body: "A short summary of one of your posts", prompt: "Summarise my post " },
];

const ENDINGS: Partial<Record<Extract<Turn, { role: "bot" }>["view"]["status"], string>> = {
  stopped: "Stopped.",
};

type BotTurn = Extract<Turn, { role: "bot" }>;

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
  steps,
  onRetry,
  onEdit,
  onDecide,
  drafting,
}: {
  turn: BotTurn;
  last: boolean;
  busy: boolean;
  /** What this page can do about a turn that failed. */
  steps: Steps;
  onRetry: () => void;
  onEdit: () => void;
  onDecide: (call: string, approve: boolean) => Promise<boolean>;
  /** The cards of the drafting jobs this answer offered. */
  drafting?: ReactNode;
}) {
  const { view } = turn;
  const { stop, keepWaiting, send } = useAssistantThread();
  const streaming = view.status === "streaming";
  const asked = waitingForOwner(view);
  const diagramGate = useDiagramGate(asked.map((item) => item.call));
  return (
    <div className={`bot${streaming ? " working" : ""}`}>
      <span className="av">
        <Spark />
      </span>
      <div className="tx">
        <RunLine
          view={view}
          askedAt={turn.at}
          onKeepWaiting={keepWaiting}
          onRetry={() => {
            stop();
            onRetry();
          }}
          onStop={stop}
        />
        {streaming && <PartialCard cards={view.partials} />}
        {view.text && <RichAnswer text={view.text} streaming={streaming} />}
        {turn.planned && view.status === "done" && view.text && last && <PlanCard estimate={view.estimate} busy={busy} onRun={() => void send("Go on with the plan.")} />}
        {!view.text && streaming && view.steps.length === 0 && !view.held && view.pending.length === 0 && <Waiting />}
        {asked.map((item) => {
          const said = describeCall(item.call);
          const diagrams = diagramGate(item.call);
          const checks = view.checks?.[item.call.id];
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
              <OpenFindings findings={diagrams.finding ? [...(checks ?? []), diagrams.finding] : checks} />
              {item.unsent && <RefusedNote reason={NOT_SENT} onRetry={() => void onDecide(item.call.id, item.unsent === "accept")} />}
              <div className="ag-tw">
                <button className="k-btn xs go" type="button" disabled={diagrams.blocked} onClick={() => void onDecide(item.call.id, true)}>{said.allow}</button>
                <button className="k-btn xs" type="button" onClick={() => void onDecide(item.call.id, false)}>{said.refuse}</button>
              </div>
            </div>
          );
        })}
        <AnswerAll calls={asked.map((item) => item.call)} onAnswer={(call, approve) => onDecide(call.id, approve)} />
        {view.runId && mayHaveChanged(view) && <Changes runs={[view.runId]} live={isGoing(view)} stamp={changeStamp(view)} />}
        {view.denied.length > 0 && (
          <p className="ag-cnt">Couldn&apos;t use: {view.denied.map((item) => item.call.tool).join(", ")}</p>
        )}
        {drafting}
        {ENDINGS[view.status] && <p className="ag-cnt">{ENDINGS[view.status]}</p>}
        {view.problem && say(view.problem).place !== "banner" && <Notice problem={view.problem} steps={{ retry: onRetry, ask_again: onRetry, stop, ...steps }} />}
        {view.text && !isGoing(view) && <AnswerActions turn={turn} last={last} busy={busy} onRegenerate={onRetry} onEdit={onEdit} />}
      </div>
    </div>
  );
}

/** The three conversations last worked on, offered under the starters of an empty chat (board 30, "Recent"). */
function Recent({ open }: { open: (id: string) => void }) {
  const rows = useRecentThreads(3);
  const { busy } = useAssistantThread();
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

const sayProblem = (text: string | null) => void (text && showToast({ tone: "error", text }));

/**
 * The transcript and the composer of the one assistant thread, shared by the Assistant page and the docked panel. `header`
 * is the page's title bar; the panel brings its own and passes none.
 */
export default function AssistantChat({ header, autoFocus = false }: { header?: ReactNode; autoFocus?: boolean }) {
  const { turns, busy, restoring, decide, historyOpen, openThread, thread, newChat, stop, armSmallModel } = useAssistantThread();
  const { width } = useViewport();
  const composer = useRef<ComposerHandle>(null);
  const drafting = useDraftingJobs(turns);
  const feed = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  /** When the owner last wheeled, touched or keyed the feed: only a scroll right after that means "let me read", not growth. */
  const lastHandled = useRef(0);
  const [away, setAway] = useState(false);
  const firstTurn = turns[0]?.id;
  const empty = turns.length === 0 && !restoring;

  const scrollToEnd = useCallback((smooth = false) => {
    const el = feed.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "instant" });
  }, []);

  // Another conversation opens at its end; an empty chat is a page read from its top.
  useLayoutEffect(() => {
    stick.current = true;
    setAway(false);
    if (firstTurn) scrollToEnd();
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
    if (stick.current && turns.length > 0) scrollToEnd();
  }, [turns, scrollToEnd]);

  useHandedRequest(composer, openThread, sayProblem);

  const beside = Boolean(header) && width >= HISTORY_BESIDE_MIN;
  const lastBot = turns.findLast((turn) => turn.role === "bot");
  const lastAsked = turns.findLast((turn) => turn.role === "me");
  const now = new Date();
  const stepsFor = (prompt: string): Steps => ({
    retry_small: () => {
      armSmallModel();
      composer.current?.submit(prompt);
    },
    reword: () => composer.current?.setDraft(prompt),
    new_chat: newChat,
    reopen: thread ? () => void openThread(thread.id).catch(() => undefined) : undefined,
  });
  let previousAt: number | undefined;

  return (
    <div className={`ag-cb${header ? "" : " bare"}${historyOpen ? " hist" : ""}`}>
      {header}
      <History beside={beside} />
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
                    onClick={() => (starter.prompt.endsWith(" ") ? composer.current?.setDraft(starter.prompt) : composer.current?.submit(starter.prompt))}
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
              <PanelBanner turns={turns} onStop={stop} />
              {turns.map((turn) => {
                const separator = startsNewStretch(previousAt, turn.at) && turn.role === "me" ? separatorLabel(turn.at, now) : null;
                if (turn.role === "me") previousAt = turn.at;
                return (
                  <Fragment key={turn.id}>
                    {separator && <span className="day">{separator}</span>}
                    {turn.role === "me" ? (
                      <div className="me">
                        {turn.text}
                        {turn.attached && (
                          <div className="srcs">
                            {turn.attached.map((name) => (
                              <span className="chip" key={name}>
                                {name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <Bot
                        turn={turn}
                        last={turn === lastBot}
                        busy={busy}
                        steps={stepsFor(turn.prompt)}
                        onRetry={() => composer.current?.submit(turn.prompt)}
                        onEdit={() => lastAsked?.role === "me" && composer.current?.setDraft(lastAsked.text)}
                        onDecide={(call, approve) => decide(turn.id, call, approve)}
                        drafting={drafting.jobs.get(turn.view.runId ?? "")?.map((id) => <DraftingCard key={id} id={id} stamp={drafting.stamp} say={(text) => composer.current?.submit(text)} />)}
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
          <Composer ref={composer} variant="page" autoFocus={autoFocus} onSent={() => requestAnimationFrame(() => {
            stick.current = true;
            setAway(false);
            scrollToEnd(true);
          })} />
          <div className="fine">It can be wrong, and it never publishes. You press the last button.</div>
        </div>
    </div>
  );
}

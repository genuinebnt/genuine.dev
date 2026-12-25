"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useViewport } from "../../../hooks/useViewport";
import { FestivalLayer } from "../../FestivalLayer";
import { useAssistantThread } from "./AssistantProvider";
import { askedOf, changeStamp, isGoing, mayHaveChanged, notLet, waitingForOwner } from "../../../lib/agent/reducer";
import { separatorLabel, startsNewStretch } from "../../../lib/agent/chatText";
import { SentWith } from "./FileCard";
import { SentWords } from "./PointedAt";
import { Spark } from "./icons";
import { useRecentThreads } from "./useRecentThreads";
import History from "./History";
import ContextDrawer from "./ContextDrawer";
import RichAnswer from "../../ai/RichAnswer";
import { useSourcesAhead } from "./useSourcesAhead";
import WaitingCards from "./WaitingCards";
import Changes from "./Changes";
import SetupCard from "./SetupCard";
import RoutineButtons from "./RoutineButtons";
import AnswerActions from "./AnswerActions";
import type { Reply } from "../../../lib/agent/reply";
import type { Place } from "../../../lib/agent/waiting";
import { plural } from "../../../lib/plural";
import Composer, { type Aim, type ComposerHandle } from "./Composer";
import RunLine from "./RunLine";
import PageProposal from "./PageProposal";
import ProposalCard from "./ProposalCard";
import ComingBlocks from "./ComingBlocks";
import { WrittenAs } from "./OrAs";
import { useBlockPlaces } from "./useBlockPlaces";
import PartialCard from "./PartialCard";
import InLine, { isInLine, messageState } from "./InLine";
import PlanCard from "./PlanCard";
import Restoring from "./Restoring";
import type { Steps } from "./Notice";
import TurnProblem, { workedAfter } from "./TurnProblem";
import Closable from "./Closable";
import PanelBanner from "./PanelBanner";
import QuotedLine from "./QuotedLine";
import ReplyToSelection from "./ReplyToSelection";
import Speaker from "./Speaker";
import DraftingCard from "./drafting/DraftingCard";
import { useDraftingJobs } from "./drafting/useDraftingJobs";
import CoverOffers from "./covers/CoverOffers";
import { useGoToAnswer } from "./useGoToAnswer";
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
  over,
  busy,
  steps,
  onRetry,
  onAskAgain,
  onAim,
  onReply,
  onWrite,
  onSay,
  onDecide,
  drafting,
}: {
  turn: BotTurn;
  last: boolean;
  /** A later message was answered. */
  over: boolean;
  busy: boolean;
  /** What this page can do about a turn that failed. */
  steps: Steps;
  onRetry: () => void;
  onAskAgain: (place: Place) => void;
  onAim: (at: Aim, text?: string) => void;
  onReply: (reply: Reply) => void;
  /** Puts words in the message box for the owner to finish. */
  onWrite: (text: string) => void;
  /** Adds words to this run while it goes, or sends them. */
  onSay: (text: string) => Promise<void>;
  onDecide: (call: string, approve: boolean, words?: string) => Promise<boolean>;
  /** The cards of the drafting jobs this answer offered. */
  drafting?: ReactNode;
}) {
  const { view } = turn;
  const { stop, keepWaiting, send } = useAssistantThread();
  const streaming = view.status === "streaming";
  const asked = waitingForOwner(view);
  const places = useBlockPlaces(turn);
  useSourcesAhead(view);
  return (
    <div className={`bot${streaming ? " working" : ""}`}>
      <span className="av">
        <Spark />
        {streaming && <FestivalLayer />}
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
        {view.text && (
          <div data-run={view.runId}>
            <RichAnswer text={view.text} streaming={streaming} placed={places.coming.length > 0} />
          </div>
        )}
        {last && places.asked && places.written.length > 0 && !isGoing(view) && <WrittenAs names={places.written} onSay={(text) => void onSay(text)} />}
        {turn.planned && view.status === "done" && view.text && last && (
          <Closable name={`plan ${view.runId}`} folded="The plan is ready to run">
            <PlanCard estimate={view.estimate} busy={busy} onRun={() => void send("Go on with the plan.")} />
          </Closable>
        )}
        {!view.text && streaming && view.steps.length === 0 && !view.held && view.pending.length === 0 && places.coming.length === 0 && <Waiting />}
        <WaitingCards
          oneByOne={places.asked}
          calls={asked.map((item) => item.call)}
          askedOf={(call) => askedOf(view, call)}
          card={(call) => {
            const unsent = asked.find((item) => item.call === call)?.unsent;
            const place = places.placeOf(call, { say: onSay, refuse: (id) => onDecide(id, false) });
            const answer = {
              call,
              asker: askedOf(view, call),
              onAllow: (words?: string) => void onDecide(call.id, true, words),
              onRefuse: () => void onDecide(call.id, false),
              onAskChange: (words: string) => {
                void onDecide(call.id, false);
                onWrite(words);
              },
            };
            if (!place) return <PageProposal {...answer} checks={view.checks?.[call.id]} unsent={unsent} />;
            return <ProposalCard {...answer} findings={view.checks?.[call.id]} unsent={unsent && { answer: unsent }} place={place} />;
          }}
          onAnswer={(call, approve, words) => onDecide(call.id, approve, words)}
        />
        <ComingBlocks coming={places.coming} />
        {view.runId && mayHaveChanged(view) && <Changes runs={[view.runId]} live={isGoing(view)} stamp={changeStamp(view)} />}
        {notLet(view).length > 0 && <p className="ag-cnt">Couldn&apos;t use: {notLet(view).join(", ")}</p>}
        <CoverOffers view={view} />
        {drafting}
        {ENDINGS[view.status] && <p className="ag-cnt">{ENDINGS[view.status]}</p>}
        <TurnProblem turn={turn} over={over} steps={{ retry: onRetry, ask_again: onRetry, stop, ...steps }} />
        {view.text && !isGoing(view) && <AnswerActions turn={turn} last={last} onAskAgain={onAskAgain} onAim={onAim} onReply={onReply} />}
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
          <span>{row.pinned ? "pinned" : plural(row.turns, "turn")}</span>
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
export default function AssistantChat({ header, context, autoFocus = false }: { header?: ReactNode; /** The Context drawer beside the conversation, opened from the title bar. */ context?: { open: boolean; onClose: () => void }; autoFocus?: boolean }) {
  const { turns, busy, restoring, decide, historyOpen, openThread, thread, newChat, stop, resume, armSmallModel } = useAssistantThread();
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
  const letGo = useCallback(() => void (stick.current = false), []);
  useGoToAnswer(feed, "page", letGo);
  const replyTo = useCallback((reply: Reply) => composer.current?.replyTo(reply), []);

  const beside = Boolean(header) && width >= HISTORY_BESIDE_MIN;
  const lastBot = turns.findLast((turn) => turn.role === "bot");
  const now = new Date();
  const stepsFor = ({ prompt, reply }: BotTurn): Steps => ({
    retry_small: () => {
      armSmallModel();
      composer.current?.submit(prompt, undefined, reply ?? null);
    },
    reword: () => composer.current?.setDraft(prompt),
    new_chat: newChat,
    reopen: thread ? () => void openThread(thread.id).catch(() => undefined) : undefined,
  });
  let previousAt: number | undefined;

  return (
    <div className={`ag-cb${header ? "" : " bare"}${historyOpen ? " hist" : ""}${context?.open ? " ctx" : ""}`} data-chat="">
      {header}
      <History beside={beside} />
      {context && <ContextDrawer {...context} />}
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
              {restoring && turns.length === 0 && <Restoring />}
              <PanelBanner turns={turns} onStop={stop} />
              {turns.map((turn, at) => {
                const state = turn.role === "me" ? messageState(turns, at) : null;
                if (state === "unsent") return null;
                if (turn.role === "bot" && isInLine(turn.view)) return <InLine key={turn.id} view={turn.view} prompt={turn.prompt} onCancel={stop} onAgain={() => composer.current?.submit(turn.prompt, undefined, turn.reply ?? null)} onResume={resume} />;
                const separator = startsNewStretch(previousAt, turn.at) && turn.role === "me" ? separatorLabel(turn.at, now) : null;
                if (turn.role === "me") previousAt = turn.at;
                return (
                  <Fragment key={turn.id}>
                    {separator && <span className="day">{separator}</span>}
                    <Speaker role={turn.role} />
                    {turn.role === "me" ? (
                      <div className={state === "waiting" ? "me wait" : "me"}>
                        {turn.reply && <QuotedLine reply={turn.reply} />}
                        <SentWith files={turn.files} />
                        <SentWords text={turn.text} files={turn.files} />
                      </div>
                    ) : (
                      <Bot
                        turn={turn}
                        last={turn === lastBot}
                        over={workedAfter(turns, turn)}
                        busy={busy}
                        steps={stepsFor(turn)}
                        onRetry={() => composer.current?.submit(turn.prompt, undefined, turn.reply ?? null)}
                        onAskAgain={(place) => composer.current?.submit(turn.prompt, place)}
                        onAim={(at, text) => composer.current?.goOnFrom(at, text)}
                        onReply={replyTo}
                        onWrite={(text) => composer.current?.setDraft(text)}
                        onSay={async (text) => composer.current?.say(text)}
                        onDecide={(call, approve, words) => decide(turn.id, call, approve, words)}
                        drafting={drafting.jobs.get(turn.view.runId ?? "")?.map((id) => <DraftingCard key={id} id={id} stamp={drafting.stamp} say={(text) => composer.current?.submit(text)} />)}
                      />
                    )}
                  </Fragment>
                );
              })}
              <ReplyToSelection chat={column} turns={turns} onReply={replyTo} />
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

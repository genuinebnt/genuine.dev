"use client";

import { Fragment, useRef, type ReactNode, type RefObject } from "react";
import RichAnswer from "../../ai/RichAnswer";
import WaitingCards from "./WaitingCards";
import Changes from "./Changes";
import AnswerActions from "./AnswerActions";
import PartialCard from "./PartialCard";
import InLine, { isInLine, messageState } from "./InLine";
import PlanCard from "./PlanCard";
import DraftingCard from "./drafting/DraftingCard";
import { useDraftingJobs } from "./drafting/useDraftingJobs";
import CoverOffers from "./covers/CoverOffers";
import { SentWith } from "./FileCard";
import { SentWords } from "./PointedAt";
import ProposalCard from "./ProposalCard";
import ComingBlocks from "./ComingBlocks";
import { WrittenAs } from "./OrAs";
import { useBlockPlaces } from "./useBlockPlaces";
import RunCard from "./RunCard";
import RunLine from "./RunLine";
import QuotedLine from "./QuotedLine";
import ReplyToSelection from "./ReplyToSelection";
import Speaker from "./Speaker";
import { askedOf, changeStamp, isGoing, mayHaveChanged, notLet, waitingForOwner } from "../../../lib/agent/reducer";
import type { Reply } from "../../../lib/agent/reply";
import type { Steps } from "./Notice";
import TurnProblem, { workedAfter } from "./TurnProblem";
import Closable from "./Closable";
import PanelBanner from "./PanelBanner";
import type { ComposerHandle } from "./Composer";
import { useSourcesAhead } from "./useSourcesAhead";
import type { Turn } from "./useAssistant";

const ENDINGS: Record<string, string> = {
  stopped: "Stopped.",
};

type BotTurn = Extract<Turn, { role: "bot" }>;

/** Lines where the answer will be, after 0.3 s, while a run has said nothing yet. */
function Waiting() {
  return (
    <div className="msg ai waiting">
      <span className="skel" aria-hidden="true">
        <span style={{ ["--w" as string]: "88%" }} />
        <span style={{ ["--w" as string]: "62%" }} />
      </span>
    </div>
  );
}

function Bot({ turn, number, last, over, steps, onStop, onKeepWaiting, onRetry, onDecide, onTryAgain, onRunPlan, onChanged, aboutSelection, composer, drafting }: { drafting?: ReactNode; turn: BotTurn; number: number; last: boolean; /** A later message was answered. */ over: boolean; composer?: RefObject<ComposerHandle | null>; steps: Steps; onStop: () => void; onKeepWaiting?: () => void; onRetry: () => void; onDecide: (call: string, approve: boolean, words?: string) => Promise<boolean>; onTryAgain: (call: string) => void; onRunPlan?: () => void; onChanged?: () => void; aboutSelection?: { fix: () => void; source: () => void } }) {
  const { view } = turn;
  const asked = waitingForOwner(view);
  const places = useBlockPlaces(turn);
  useSourcesAhead(view);
  return (
    <>
      <Speaker role="bot" />
      {view.status === "streaming" ? (
        <RunLine
          view={view}
          askedAt={turn.at}
          label={`Run ${number}`}
          onKeepWaiting={onKeepWaiting}
          onRetry={() => {
            onStop();
            onRetry();
          }}
          onStop={onStop}
        />
      ) : (
        <RunCard view={view} number={number} goesOn={Boolean(composer)} />
      )}
      {view.status === "streaming" && <PartialCard cards={view.partials} />}
      {view.text && (
        <div className="msg ai" data-run={view.runId}>
          <RichAnswer text={view.text} streaming={view.status === "streaming"} placed={places.coming.length > 0} />
        </div>
      )}
      {composer && last && places.asked && places.written.length > 0 && !isGoing(view) && <WrittenAs names={places.written} onSay={(text) => void composer.current?.say(text)} />}
      {!view.text && view.status === "streaming" && !view.held && view.pending.length === 0 && places.coming.length === 0 && <Waiting />}
      {turn.planned && onRunPlan && last && view.status === "done" && view.text && (
        <Closable name={`plan ${view.runId}`} folded="The plan is ready to run">
          <PlanCard estimate={view.estimate} busy={false} onRun={onRunPlan} />
        </Closable>
      )}
      {aboutSelection && view.status === "done" && view.text && (
        <div className="k-ai-acts">
          <button type="button" onClick={aboutSelection.fix}>
            Suggest a fix as a diff
          </button>
          <button type="button" onClick={aboutSelection.source}>
            Find a source
          </button>
        </div>
      )}
      {composer && view.text && view.status === "done" && (
        <AnswerActions narrow turn={turn} last={last} onAskAgain={(place) => composer.current?.submit(turn.prompt, place)} onAim={(at, text) => composer.current?.goOnFrom(at, text)} onReply={(reply) => composer.current?.replyTo(reply)} />
      )}
      <WaitingCards
        oneByOne={places.asked}
        calls={asked.map((item) => item.call)}
        askedOf={(call) => askedOf(view, call)}
        card={(call) => {
          const unsent = asked.find((item) => item.call === call)?.unsent;
          const place = composer && places.placeOf(call, { say: async (text) => composer.current?.say(text), refuse: (id) => onDecide(id, false) });
          return <ProposalCard call={call} place={place ?? undefined} asker={askedOf(view, call)} findings={view.checks?.[call.id]} unsent={unsent && { answer: unsent }} onAllow={(words) => void onDecide(call.id, true, words)} onRefuse={() => void onDecide(call.id, false)} onTryAgain={() => onTryAgain(call.id)} onAskChange={composer && ((words) => {
            void onDecide(call.id, false);
            composer.current?.setDraft(words);
          })} />;
        }}
        onAnswer={(call, approve, words) => onDecide(call.id, approve, words)}
      />
      <ComingBlocks coming={places.coming} />
      {/* Right where the cards were, so Undo is there as soon as the change is made. */}
      {view.runId && mayHaveChanged(view) && <Changes runs={[view.runId]} live={isGoing(view)} stamp={changeStamp(view)} onAdded={onChanged} />}
      {notLet(view).length > 0 && <p className="note">Couldn&apos;t use: {notLet(view).join(", ")}</p>}
      <CoverOffers view={view} />
      {drafting}
      {ENDINGS[view.status] && <p className="note">{ENDINGS[view.status]}</p>}
      <TurnProblem turn={turn} over={over} steps={steps} />
    </>
  );
}

/** What the owner can do with the last answer when a selection is attached to the question. */
export type AboutSelection = { fix: (answer: string) => void; source: () => void };

/**
 * The conversation itself, one component for every place that shows the assistant's thread in a narrow column: the panel, the phone
 * sheet and the editor's AI tab (docs/AGENT-PLAN.md §52). Each run shows its steps, its answer, the changes it proposes with Allow and
 * Refuse, and what it changed, so a place that used to show only text now shows the same proposals as the others.
 */
export default function Transcript({
  turns,
  onStop,
  onResume,
  onKeepWaiting,
  onRetry,
  onDecide,
  onTryAgain,
  onRunPlan,
  onChanged,
  aboutSelection,
  composer,
  nextSteps,
}: {
  turns: Turn[];
  onStop: () => void;
  /** Lets the paused conversation go on. */
  onResume: () => void;
  /** The owner chose to wait out a stalled run; without it a stall offers no such button. */
  onKeepWaiting?: () => void;
  /** `reply` is what the message was about when it is sent again. */
  onRetry: (prompt: string, reply?: Reply | null) => void;
  /** True when the answer reached the run. `words` are the owner's, when they edited the change first. */
  onDecide: (turn: number, call: string, approve: boolean, words?: string) => Promise<boolean>;
  onTryAgain: (turn: number, call: string) => void;
  /** Sends the go-ahead after a plan the owner asked to see first; without it a plan shows no button. */
  onRunPlan?: () => void;
  /** A change was just made and its Undo is on screen now, below what was there. */
  onChanged?: () => void;
  aboutSelection?: AboutSelection;
  /** The message box under the conversation. With it each finished answer gets its row of actions (Copy, Regenerate, Pin…); they act on the shared assistant thread. */
  composer?: RefObject<ComposerHandle | null>;
  /** What this place can do about a failed turn besides sending it again. */
  nextSteps?: (prompt: string, reply?: Reply | null) => Steps;
}) {
  const lastBot = turns.findLast((turn) => turn.role === "bot");
  const drafting = useDraftingJobs(turns);
  const chat = useRef<HTMLDivElement>(null);
  let runNumber = 0;
  return (
    <div className="ag-tr" ref={chat}>
      <PanelBanner turns={turns} onStop={onStop} />
      {turns.map((turn, at) => {
        if (turn.role === "me") {
          const state = messageState(turns, at);
          if (state === "unsent") return null;
          return (
            <Fragment key={turn.id}>
              <Speaker role="me" />
              <SentWith files={turn.files} />
              <div className={`msg me${state === "waiting" ? " wait" : ""}`}>
                {turn.reply && <QuotedLine reply={turn.reply} />}
                <SentWords text={turn.text} files={turn.files} />
              </div>
            </Fragment>
          );
        }
        if (isInLine(turn.view)) return <InLine key={turn.id} view={turn.view} prompt={turn.prompt} onCancel={onStop} onAgain={() => onRetry(turn.prompt, turn.reply ?? null)} onResume={onResume} />;
        runNumber += 1;
        return (
          <Bot
            key={turn.id}
            turn={turn}
            number={runNumber}
            last={turn === lastBot}
            over={workedAfter(turns, turn)}
            composer={composer}
            steps={{ retry: () => onRetry(turn.prompt, turn.reply ?? null), ask_again: () => onRetry(turn.prompt, turn.reply ?? null), stop: onStop, ...nextSteps?.(turn.prompt, turn.reply ?? null) }}
            aboutSelection={aboutSelection && turn === lastBot ? { fix: () => aboutSelection.fix(turn.view.text), source: aboutSelection.source } : undefined}
            onStop={onStop}
            onKeepWaiting={onKeepWaiting}
            onRetry={() => onRetry(turn.prompt, turn.reply ?? null)}
            onDecide={(call, approve, words) => onDecide(turn.id, call, approve, words)}
            onTryAgain={(call) => onTryAgain(turn.id, call)}
            onRunPlan={onRunPlan}
            onChanged={onChanged}
            // `onRetry` sends a prompt; a card's suggestion is one.
            drafting={drafting.jobs.get(turn.view.runId ?? "")?.map((id) => <DraftingCard key={id} id={id} stamp={drafting.stamp} say={(text) => onRetry(text)} />)}
          />
        );
      })}
      {composer && <ReplyToSelection chat={chat} turns={turns} onReply={(reply) => composer.current?.replyTo(reply)} />}
    </div>
  );
}

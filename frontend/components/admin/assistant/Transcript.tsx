"use client";

import RichAnswer from "../../ai/RichAnswer";
import Changes from "./Changes";
import ProposalCard from "./ProposalCard";
import RunCard from "./RunCard";
import type { Turn } from "./useAssistant";

const ENDINGS: Record<string, string> = {
  stopped: "Stopped.",
  paused: "Paused: this month's AI spend reached the cap in Settings → AI.",
};

type BotTurn = Extract<Turn, { role: "bot" }>;

function Bot({ turn, number, onStop, onRetry, onDecide, onTryAgain, aboutSelection }: { turn: BotTurn; number: number; onStop: () => void; onRetry: () => void; onDecide: (call: string, approve: boolean) => void; onTryAgain: (call: string) => void; aboutSelection?: { fix: () => void; source: () => void } }) {
  const { view } = turn;
  return (
    <>
      <RunCard view={view} number={number} onStop={onStop} />
      {view.text && (
        <div className="msg ai">
          <RichAnswer text={view.text} streaming={view.status === "streaming"} />
        </div>
      )}
      {!view.text && view.status === "streaming" && view.steps.length === 0 && (
        <div className="msg ai">
          <span className="caret" />
        </div>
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
      {view.pending
        .filter((item) => item.kind === "owner")
        .map((item) => (
          <ProposalCard key={item.call.id} call={item.call} onAllow={() => onDecide(item.call.id, true)} onRefuse={() => onDecide(item.call.id, false)} onTryAgain={() => onTryAgain(item.call.id)} />
        ))}
      {view.denied.length > 0 && <p className="note">Couldn&apos;t use: {view.denied.map((item) => item.call.tool).join(", ")}</p>}
      {view.runId && view.status !== "streaming" && <Changes run={view.runId} />}
      {ENDINGS[view.status] && <p className="note">{ENDINGS[view.status]}</p>}
      {view.status === "failed" && (
        <div className="err">
          {view.error ?? "Something went wrong."}
          <span className="k-ai-acts">
            <button type="button" onClick={onRetry}>
              Retry
            </button>
          </span>
        </div>
      )}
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
  onRetry,
  onDecide,
  onTryAgain,
  aboutSelection,
}: {
  turns: Turn[];
  onStop: () => void;
  onRetry: (prompt: string) => void;
  onDecide: (turn: number, call: string, approve: boolean) => void;
  onTryAgain: (turn: number, call: string) => void;
  aboutSelection?: AboutSelection;
}) {
  const lastBot = turns.findLast((turn) => turn.role === "bot");
  let runNumber = 0;
  return (
    <div className="ag-tr">
      {turns.map((turn) => {
        if (turn.role === "me") {
          return (
            <div className="msg me" key={turn.id}>
              {turn.text}
            </div>
          );
        }
        runNumber += 1;
        return (
          <Bot
            key={turn.id}
            turn={turn}
            number={runNumber}
            aboutSelection={aboutSelection && turn === lastBot ? { fix: () => aboutSelection.fix(turn.view.text), source: aboutSelection.source } : undefined}
            onStop={onStop}
            onRetry={() => onRetry(turn.prompt)}
            onDecide={(call, approve) => onDecide(turn.id, call, approve)}
            onTryAgain={(call) => onTryAgain(turn.id, call)}
          />
        );
      })}
    </div>
  );
}

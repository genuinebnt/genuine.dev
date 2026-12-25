import { say } from "../../../lib/agent/messages";
import Closable from "./Closable";
import { CutShortNotice, wasCutShort } from "./GoOn";
import Notice, { type Steps } from "./Notice";
import type { Turn } from "./useAssistant";

type BotTurn = Extract<Turn, { role: "bot" }>;

/** Whether a message after `turn` was answered, which is when its problem stops mattering. */
export const workedAfter = (turns: Turn[], turn: BotTurn) => turns.slice(turns.indexOf(turn) + 1).some((later) => later.role === "bot" && later.view.status === "done");

/**
 * What went wrong with a turn. It can be closed, and closes by itself once a later message was answered. An answer that was cut off
 * keeps one small line saying so, so that the conversation never looks complete when it is not.
 */
export default function TurnProblem({ turn, over, steps }: { turn: BotTurn; over: boolean; steps: Steps }) {
  const { problem, status, text, runId } = turn.view;
  if (!problem || say(problem).place === "banner") return null;
  const cutOff = text ? "This answer was not finished" : "This message got no answer";
  return (
    <Closable name={`problem ${runId ?? turn.at}`} over={over} folded={status === "done" ? undefined : cutOff}>
      {runId && wasCutShort(turn.view) ? <CutShortNotice run={runId} problem={problem} steps={steps} /> : <Notice problem={problem} steps={steps} />}
    </Closable>
  );
}

/**
 * Every message the assistant says when something goes wrong, finishes out of sight or makes the owner wait
 * (docs/AGENT-PLAN.md §56, board "Undo, resume, retry, messages"). Each one is written once, with three parts: what happened,
 * what it means for the owner's work, and one next step as a verb. `messages.test.ts` fails the build when a part is missing.
 *
 * Plain words, no blame, no codes in the text (the cause code goes in the Details line), sentence case, past tense for facts.
 * `{name}` in a text is filled by `say`.
 */

import type { WaitReason } from "./wire";

export type Tone = "ok" | "info" | "warn" | "error";

/** Size follows place: a toast for something that happened in front of you, inline where the problem is, a banner for a state of the whole panel. */
export type Place = "toast" | "inline" | "banner" | "inbox";

/** What the button does. The screen that shows the message decides how; one it cannot do is left off. */
export type NextStep =
  | "retry"
  | "retry_small"
  | "reword"
  | "go_on"
  | "new_chat"
  | "reopen"
  | "ai_settings"
  | "ai_key"
  | "ai_switch"
  | "raise_cap"
  | "sign_in"
  | "stop"
  | "see_why"
  | "ask_again"
  | "review";

type Button = { label: string; step: NextStep };

export type Entry = {
  place: Place;
  tone: Tone;
  /** A stable code for the Details line and for support. */
  cause: string;
  /** What happened. */
  what: string;
  /** What it means for the owner's work. */
  means: string;
  next: Button;
  /** A second choice, when there is a real one. */
  also?: Button;
};

const RETRY: Button = { label: "Retry", step: "retry" };
const REWORD: Button = { label: "Edit the question", step: "reword" };
const GO_ON: Button = { label: "Go on", step: "go_on" };
const AI_SETTINGS: Button = { label: "Open AI settings", step: "ai_settings" };
const AI_KEY: Button = { label: "Open AI settings", step: "ai_key" };
const SMALL: Button = { label: "Use small model", step: "retry_small" };
const LISTED = "Anything it already changed is listed under the answer.";
const MORE = `“Go on” takes it up where it stopped, with as much again. ${LISTED}`;
const KEPT = `Your message is kept. ${LISTED}`;

export const CATALOGUE = {
  // The model.
  model_unreachable: { place: "inline", tone: "error", cause: "model.transient", what: "The model could not be reached", means: KEPT, next: RETRY, also: SMALL },
  rate_limited: { place: "inline", tone: "error", cause: "model.rate_limited", what: "The model’s service reached its limit", means: `${KEPT} If it fails again in a minute, today’s allowance for this model may be used up.`, next: RETRY, also: SMALL },
  model_stalled: { place: "inline", tone: "error", cause: "model.timeout", what: "The model stopped answering partway", means: `Anything it wrote is above. ${LISTED}`, next: RETRY, also: SMALL },
  model_key_refused: { place: "inline", tone: "error", cause: "model.auth", what: "The model’s key was refused", means: KEPT, next: AI_KEY },
  key_missing: { place: "inline", tone: "error", cause: "model.no_key", what: "No key is saved for the model", means: "Your message was not sent. The assistant cannot answer until a key is saved.", next: AI_KEY },
  context_too_long: { place: "inline", tone: "error", cause: "model.context_too_long", what: "This conversation grew too long for the model", means: "Nothing was lost. The conversation stays in History.", next: { label: "Start a new chat", step: "new_chat" } },
  model_refused: { place: "inline", tone: "warn", cause: "model.refused", what: "The model declined to answer this", means: "Nothing was changed.", next: REWORD },
  model_failed: { place: "inline", tone: "error", cause: "model.unknown", what: "The model call failed", means: KEPT, next: RETRY },

  // Waiting on purpose.
  retrying: { place: "inline", tone: "info", cause: "wait.retrying", what: "The model did not answer", means: "Your message is kept. Trying again in {seconds} s.", next: { label: "Stop", step: "stop" } },
  slowed_down: { place: "inline", tone: "info", cause: "wait.rate_limited", what: "The model asked for a pause", means: "Your message is kept. Trying again in {seconds} s.", next: { label: "Stop", step: "stop" } },
  circuit_open: { place: "banner", tone: "warn", cause: "wait.circuit_open", what: "The model keeps failing", means: "Your run is waiting and goes on by itself when the model answers again. Nothing is lost.", next: { label: "Stop the run", step: "stop" }, also: AI_SETTINGS },

  // A run that stopped itself.
  max_steps: { place: "inline", tone: "warn", cause: "run.max_steps", what: "It used all its steps before finishing", means: MORE, next: GO_ON, also: REWORD },
  wall_time: { place: "inline", tone: "warn", cause: "run.wall_time", what: "It ran out of time before finishing", means: MORE, next: GO_ON, also: REWORD },
  token_limit: { place: "inline", tone: "warn", cause: "run.tokens", what: "It reached this run’s size limit before finishing", means: MORE, next: GO_ON, also: REWORD },
  cost_limit: { place: "inline", tone: "warn", cause: "run.cost", what: "It reached this run’s spending limit before finishing", means: MORE, next: GO_ON, also: REWORD },
  tools_failing: { place: "inline", tone: "error", cause: "run.consecutive_tool_errors", what: "Its tools kept failing, so it stopped", means: LISTED, next: RETRY },
  same_failure: { place: "inline", tone: "error", cause: "run.repeated_failure", what: "The same step failed three times, so it stopped", means: `“{tool}” could not finish. ${LISTED}`, next: RETRY },
  going_in_circles: { place: "inline", tone: "warn", cause: "run.stagnation", what: "It was going in circles, so it stopped", means: LISTED, next: REWORD },
  gave_up: { place: "inline", tone: "warn", cause: "run.gave_up", what: "It could not finish this", means: "{reason}", next: REWORD },
  stopped_early: { place: "inline", tone: "warn", cause: "run.stopped", what: "It stopped before finishing", means: LISTED, next: RETRY },
  answer_unfinished: { place: "inline", tone: "warn", cause: "run.unfinished", what: "That answer was not finished", means: "Your question is kept in the conversation.", next: RETRY },
  stopped_by_you: { place: "inline", tone: "info", cause: "run.stopped_by_you", what: "You stopped this before it answered", means: "Your question is kept in the conversation.", next: RETRY },
  no_answer: { place: "inline", tone: "warn", cause: "run.no_answer", what: "The assistant did not answer", means: LISTED, next: RETRY },
  needs_your_yes: { place: "inline", tone: "info", cause: "run.needs_owner", what: "The assistant needs your OK for something", means: "Open the conversation to answer.", next: { label: "Open the conversation", step: "reopen" } },
  run_fault: { place: "inline", tone: "error", cause: "run.fault", what: "The assistant could not carry on this run", means: LISTED, next: RETRY },

  // Starting a run.
  cap_reached: { place: "banner", tone: "warn", cause: "budget.cap", what: "The AI budget is used up", means: "Your work is kept. A run that is waiting goes on by itself once there is budget again. The monthly cap resets on {date}.", next: { label: "Raise the cap", step: "raise_cap" } },
  assistant_off: { place: "inline", tone: "warn", cause: "start.switched_off", what: "The assistant is switched off", means: "Your message was not sent. Nothing was lost.", next: { label: "Open AI settings", step: "ai_switch" } },
  daily_limit: { place: "inline", tone: "warn", cause: "budget.day", what: "The assistant reached a limit you set", means: "{reason} Your message was not started.", next: AI_SETTINGS },
  server_busy: { place: "inline", tone: "warn", cause: "start.busy", what: "The assistant is busy with other requests", means: "Your message was not started. It is shown above.", next: RETRY },
  server_restarting: { place: "inline", tone: "warn", cause: "start.unavailable", what: "The server was restarting", means: "Your message was not started. It is shown above.", next: RETRY },
  signed_out: { place: "inline", tone: "warn", cause: "start.signed_out", what: "You are signed out", means: "Your message was not sent.", next: { label: "Sign in", step: "sign_in" } },
  start_refused: { place: "inline", tone: "error", cause: "start.refused", what: "The assistant did not start", means: "{reason}", next: RETRY },

  // The connection.
  offline: { place: "inline", tone: "warn", cause: "net.offline", what: "You are offline", means: "Your message did not reach the assistant. It is shown above.", next: RETRY },
  site_unreachable: { place: "inline", tone: "error", cause: "net.unreachable", what: "The assistant could not be reached", means: "Your message may not have arrived. It is shown above.", next: RETRY },
  connection_lost: { place: "inline", tone: "warn", cause: "net.dropped", what: "The connection dropped before the answer finished", means: "The run may still be going on the server, and its answer is kept in the conversation.", next: { label: "Open it again", step: "reopen" } },
  conversation_not_loaded: { place: "inline", tone: "error", cause: "net.conversation", what: "That conversation could not be loaded", means: "It is kept as it was.", next: RETRY },
  draft_not_made: { place: "inline", tone: "error", cause: "net.draft", what: "A draft could not be made from that answer", means: "The answer is still here.", next: RETRY },
  timed_out: { place: "inline", tone: "warn", cause: "net.timeout", what: "The request took too long", means: "Nothing was changed by it.", next: RETRY },
  service_unreachable: { place: "inline", tone: "warn", cause: "tool.unreachable", what: "An outside service did not answer", means: "The answer was written without it.", next: RETRY },
  tool_failed: { place: "inline", tone: "warn", cause: "tool.failed", what: "A step did not work", means: "The assistant was told and carried on without it.", next: RETRY },

  // Changes and proposals.
  undo_refused: { place: "inline", tone: "warn", cause: "journal.conflict", what: "That change was left as it is", means: "{reason}", next: { label: "See why", step: "see_why" } },
  undo_failed: { place: "inline", tone: "error", cause: "journal.unreachable", what: "The change could not be taken back", means: "The server did not answer. Check the draft before trying again.", next: RETRY },
  draft_changed: { place: "inline", tone: "warn", cause: "run.draft_changed", what: "The draft changed while the run was stopped", means: "Your newer text was left as it is.", next: { label: "Check it again", step: "ask_again" } },
  stale_proposal: { place: "inline", tone: "warn", cause: "proposal.stale", what: "The proposal is out of date", means: "The text changed after it was made. Nothing was applied.", next: { label: "Ask again", step: "ask_again" } },
  proposal_not_made: { place: "inline", tone: "warn", cause: "proposal.not_waiting", what: "That change was not made", means: "Its text changed since it was suggested, or it was answered somewhere else.", next: { label: "Ask again", step: "ask_again" } },
  answer_too_late: { place: "inline", tone: "warn", cause: "proposal.run_over", what: "The run had ended before your answer reached it", means: "That change was not made. Anything made earlier is listed here with Undo.", next: { label: "Ask again", step: "ask_again" } },
  resumed: { place: "toast", tone: "info", cause: "run.resumed", what: "Picked up where it stopped", means: "The server restarted during a run. Finished steps were not repeated.", next: { label: "Open the run", step: "review" } },
  memory_stale: { place: "inline", tone: "info", cause: "memory.stale", what: "A note it remembered may be out of date", means: "The answer used it. Nothing was changed.", next: { label: "Review the note", step: "review" } },
} satisfies Record<string, Entry>;

export type MessageId = keyof typeof CATALOGUE;

/** A message as it is raised: which one, what fills its gaps, and the server's own words for the Details line. */
export type Problem = { id: MessageId; vars?: Record<string, string>; detail?: string };

/** The entry of a problem with its gaps filled. A gap with nothing to fill it closes up rather than show its name. */
export function say(problem: Problem): Entry {
  const entry: Entry = CATALOGUE[problem.id];
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (_, name: string) => problem.vars?.[name] ?? "").trim();
  return { ...entry, what: fill(entry.what), means: fill(entry.means) };
}

/** The message as one line of plain words, for a place that only has text: what happened, then what it means. */
export function sentence(problem: Problem): string {
  const { what, means } = say(problem);
  if (!means) return `${what}.`;
  return `${what}. ${/[.?…]$/.test(means) ? means : `${means}.`}`;
}

const MODEL_FAILURES: Record<string, MessageId> = {
  timeout: "model_stalled",
  transient: "model_unreachable",
  rate_limited: "rate_limited",
  auth: "model_key_refused",
  context_too_long: "context_too_long",
  refused: "model_refused",
};

const RULE_STOPS: Record<string, MessageId> = {
  max_steps: "max_steps",
  wall_time: "wall_time",
  tokens: "token_limit",
  cost: "cost_limit",
  consecutive_tool_errors: "tools_failing",
  repeated_failure: "same_failure",
  stagnation: "going_in_circles",
  gave_up: "gave_up",
};

/** The message for a model that failed for good, by the class the server reports. */
export const modelProblem = (failure: string): Problem => ({ id: MODEL_FAILURES[failure] ?? "model_failed", detail: failure });

/** The message for a run that stopped itself, by the rule that stopped it. */
export function ruleProblem(reason: { rule: string; [more: string]: unknown }): Problem {
  const said = (value: unknown) => (typeof value === "string" ? value : "");
  return {
    id: RULE_STOPS[reason.rule] ?? "stopped_early",
    vars: { tool: said(reason.tool).replace(/[._]/g, " "), reason: said(reason.reason) || "It did not say why." },
    detail: said(reason.tool) || undefined,
  };
}

/** Why the server would not start a run, from the status and the words it answered with. */
export function refusalProblem(status: number, words: string): Problem {
  const detail = `${status}: ${words}`;
  if (status === 401) return { id: "signed_out" };
  // A 429 is either a limit of the day, which only tomorrow or the settings lift, or a server with no free slot.
  if (status === 429) return /today|tomorrow|too fast/i.test(words) ? { id: "daily_limit", vars: { reason: words }, detail } : { id: "server_busy", detail };
  if (status === 503) return { id: "server_restarting", detail };
  if (/reached the cap/i.test(words)) return { id: "cap_reached", vars: { date: capResetDate(new Date()) }, detail };
  if (/switched off/i.test(words)) return { id: "assistant_off", detail };
  if (/API key/i.test(words)) return { id: "key_missing", detail };
  return { id: "start_refused", vars: { reason: words } };
}

/** An Undo or Redo the server refused, in its own words written as a sentence. */
export function undoRefusedProblem(words: string): Problem {
  const reason = words.charAt(0).toUpperCase() + words.slice(1);
  return { id: "undo_refused", vars: { reason: /[.?!…]$/.test(reason) ? reason : `${reason}.` } };
}

/** The first day of next month, when the monthly cap starts again. The month is counted in UTC, as the server counts it. */
export function capResetDate(now: Date): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return next.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** A run that is waiting on purpose: why, and for about how long from when it said so. */
export type Waiting = { why: WaitReason; ms: number };

const WAITS: Record<WaitReason, MessageId> = { retrying: "retrying", rate_limited: "slowed_down", circuit_open: "circuit_open" };

/** The message for a wait, `elapsedMs` after the run said it would wait, counting down to the next try. */
export function waitingProblem(waiting: Waiting, elapsedMs: number): Problem {
  const seconds = Math.max(1, Math.ceil((waiting.ms - elapsedMs) / 1000));
  return { id: WAITS[waiting.why], vars: { seconds: String(seconds) } };
}

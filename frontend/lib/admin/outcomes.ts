import { hasSession } from "../auth";
import { authed, type AnswerBy } from "./client";

export type Outcome = "accepted" | "rejected";

/**
 * Writes down what the owner did with a proposal, for the Quality table (plan §47, board A10). Fire and forget: a decision
 * must never wait on, or fail because of, the bookkeeping.
 */
export function recordOutcome(kind: string, outcome: Outcome, by?: AnswerBy): void {
  if (!hasSession()) return;
  // Only what the light model did alone is counted for or against it.
  const light = by?.job ? { by: { job: by.job, model: by.model } } : {};
  authed("/api/admin/ai/outcomes", { method: "POST", body: JSON.stringify({ kind, outcome, ...light }) }).catch(() => undefined);
}

export interface KindOutcomes {
  kind: string;
  accepted: number;
  rejected: number;
}

/** What one agent of the assistant proposed and cost over the window, and the window before it. */
export interface AgentOutcomes {
  agent: string;
  accepted: number;
  rejected: number;
  /** Null when no call names the agent yet, which is not the same as free. */
  cost_usd: number | null;
  accepted_before: number;
  cost_before_usd: number | null;
}

export interface Outcomes {
  days: number;
  kinds: KindOutcomes[];
  agents: AgentOutcomes[];
}

export const adminOutcomes = async (): Promise<Outcomes> => (await authed("/api/admin/ai/outcomes")).json();

/** The plan's bar (§47): a feature accepted less than 30% of the time is below it. */
export const ACCEPT_BAR = 0.3;
/** Fewer decisions than this say nothing yet: three rejections are not a verdict. */
export const MIN_DECIDED = 10;

/** One thing a model offers, and how much of it the owner kept. */
export interface KeptRow {
  label: string;
  kept: number;
  decided: number;
  /** Why it may not be worth it, once there are enough decisions to say so. */
  doubt: string | null;
}

/** Kinds the editor names itself; every other kind is a preset that rewrites what is there ("Shorten", "Fix tone"). */
const KIND_LABELS: Record<string, string> = {
  "Continue writing": "Text it continued",
  Suggest: "Suggestions while you write",
  "Write a block": "Blocks and drawings",
  "Glossary term": "Glossary terms",
};
const REWRITES = "Rewrites";

/** The assistant's own agents by name; the one the owner chats with is just the assistant. */
const agentLabel = (agent: string) => (agent === "assistant" ? "Changes by the assistant" : `Changes by ${agent}`);

/** What one accepted change cost, or null when that cannot be said. */
const costEach = (cost: number | null, accepted: number) => (cost === null || accepted === 0 ? null : cost / accepted);

/** The plan's second bar, for the assistant's agents: not twice as dear as the month before. */
function isDearer(agent: AgentOutcomes): boolean {
  const each = costEach(agent.cost_usd, agent.accepted);
  const before = costEach(agent.cost_before_usd, agent.accepted_before);
  return each !== null && before !== null && before > 0 && each >= before * 2;
}

/** What was kept of each thing a model offers, most decided first: the rows of "Was it worth it" in Analytics. */
export function keptRows({ kinds, agents }: Outcomes): KeptRow[] {
  const counts = new Map<string, { kept: number; decided: number }>();
  const dearer = new Set(agents.filter(isDearer).map((row) => agentLabel(row.agent)));
  const add = (label: string, accepted: number, rejected: number) => {
    const row = counts.get(label) ?? { kept: 0, decided: 0 };
    counts.set(label, { kept: row.kept + accepted, decided: row.decided + accepted + rejected });
  };
  for (const row of kinds) add(KIND_LABELS[row.kind] ?? REWRITES, row.accepted, row.rejected);
  for (const row of agents) add(agentLabel(row.agent), row.accepted, row.rejected);
  return [...counts]
    .filter(([, row]) => row.decided > 0)
    .map(([label, row]) => {
      const doubt = row.decided < MIN_DECIDED ? null : row.kept / row.decided < ACCEPT_BAR ? "Few were worth keeping" : dearer.has(label) ? "Each cost twice last month’s" : null;
      return { label, ...row, doubt };
    })
    .sort((a, b) => b.decided - a.decided || a.label.localeCompare(b.label));
}

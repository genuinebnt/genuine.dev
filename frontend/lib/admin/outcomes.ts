import { hasSession } from "../auth";
import { authed } from "./client";

export type Outcome = "accepted" | "rejected";

/**
 * Writes down what the owner did with a proposal, for the Quality table (plan §47, board A10). Fire and forget: a decision
 * must never wait on, or fail because of, the bookkeeping.
 */
export function recordOutcome(kind: string, outcome: Outcome): void {
  if (!hasSession()) return;
  authed("/api/admin/ai/outcomes", { method: "POST", body: JSON.stringify({ kind, outcome }) }).catch(() => undefined);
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

export type Verdict = "keep" | "below" | "too-early";

export interface Judged extends KindOutcomes {
  decided: number;
  rate: number | null;
  verdict: Verdict;
}

const costEach = (cost: number | null, accepted: number) => (cost === null || accepted === 0 ? null : cost / accepted);

export interface JudgedAgent {
  agent: string;
  decided: number;
  rate: number;
  /** What one accepted proposal cost, or null when that cannot be said. */
  each: number | null;
  verdict: Verdict | "dearer";
}

/** The plan's two bars for the assistant's own agents: accepted at least 30% of the time, and not twice as dear as the month before. */
export function judgeAgents(agents: AgentOutcomes[]): JudgedAgent[] {
  return agents.map((row) => {
    const decided = row.accepted + row.rejected;
    const rate = decided === 0 ? 0 : row.accepted / decided;
    const each = costEach(row.cost_usd, row.accepted);
    const before = costEach(row.cost_before_usd, row.accepted_before);
    const dearer = each !== null && before !== null && before > 0 && each >= before * 2;
    const verdict = decided < MIN_DECIDED ? "too-early" : rate < ACCEPT_BAR ? "below" : dearer ? "dearer" : "keep";
    return { agent: row.agent, decided, rate, each, verdict };
  });
}

/** Each kind with its accepted rate and verdict; kinds the owner has decided most come first. */
export function judge(kinds: KindOutcomes[]): Judged[] {
  return kinds
    .map((row) => {
      const decided = row.accepted + row.rejected;
      const rate = decided === 0 ? null : row.accepted / decided;
      const verdict: Verdict = decided < MIN_DECIDED || rate === null ? "too-early" : rate < ACCEPT_BAR ? "below" : "keep";
      return { ...row, decided, rate, verdict };
    })
    .sort((a, b) => b.decided - a.decided || a.kind.localeCompare(b.kind));
}

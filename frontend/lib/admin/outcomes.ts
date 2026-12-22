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

export interface Outcomes {
  days: number;
  kinds: KindOutcomes[];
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

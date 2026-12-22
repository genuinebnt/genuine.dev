import { authed } from "./client";

export type EvalCaseState = "proposed" | "kept" | "dismissed";

/** A regression test drafted from runs that ended the same way (plan §63 H3). */
export interface EvalCase {
  id: string;
  cause: string;
  /** The cause in a phrase the owner can read, e.g. "it used every step it was allowed". */
  words: string;
  /** The owner's own question from the newest such run. */
  prompt: string;
  expectation: string;
  state: EvalCaseState;
  created_at: string;
}

export const adminEvalCases = async (): Promise<EvalCase[]> => (await authed("/api/admin/agent/eval-cases")).json();

export const decideEvalCase = async (id: string, state: "kept" | "dismissed"): Promise<void> => {
  await authed(`/api/admin/agent/eval-cases/${id}`, { method: "PUT", body: JSON.stringify({ state }) });
};

/** Proposed cases first, as the server sends them; this only counts for the heading. */
export function countByState(cases: EvalCase[]): { proposed: number; kept: number } {
  return {
    proposed: cases.filter((one) => one.state === "proposed").length,
    kept: cases.filter((one) => one.state === "kept").length,
  };
}

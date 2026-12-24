import { authed } from "./client";

export type EvalCaseState = "proposed" | "kept" | "dismissed";

/** A question to test again, from runs that ended the same way (plan §63 H3) or an answer the owner said was wrong (§41). */
export interface EvalCase {
  id: string;
  cause: string;
  /** The cause in a phrase the owner can read, e.g. "it used every step it was allowed". */
  words: string;
  /** The owner's own question from the newest such run. */
  prompt: string;
  expectation: string;
  state: EvalCaseState;
  /** Its answer was marked "This was wrong"; otherwise it was drafted from runs that ended the same way. */
  said_wrong: boolean;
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

/** A run the owner saved as a test (plan §14), played again under today's rules when the list is asked for. No model is called. */
export type RunTest = {
  id: string;
  source_run: string;
  prompt: string;
  /** The shared cause it was drafted from; null for a run saved by hand. */
  cause: string | null;
  /** How many tool calls the run made. */
  calls: number;
  created_at: string;
} & ({ result: "passes" } | { result: "changed" | "still_fails" | "unplayable"; what: string });

export const adminRunTests = async (): Promise<RunTest[]> => (await authed("/api/admin/agent/run-tests")).json();

export const saveRunAsTest = async (run: string): Promise<{ id: string }> => (await authed(`/api/admin/agent/runs/${run}/test`, { method: "POST" })).json();

export const removeRunTest = async (id: string): Promise<void> => {
  await authed(`/api/admin/agent/run-tests/${id}`, { method: "DELETE" });
};

/** How a test went, as its chip and the sentence beside it. */
export function verdictOf(test: RunTest): { chip: string; tone: "g" | "w" | "b" | ""; says: string } {
  switch (test.result) {
    case "passes":
      return { chip: "passes", tone: "g", says: test.cause ? "it no longer ends that way" : "it goes as it did when you saved it" };
    case "changed":
      return { chip: "changed", tone: "w", says: test.what };
    case "still_fails":
      return { chip: "still fails", tone: "b", says: test.what };
    case "unplayable":
      return { chip: "can’t be played", tone: "", says: test.what };
  }
}

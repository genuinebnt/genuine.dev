import { describe, expect, it, vi } from "vitest";
import { CaseTrial, tableRows, trialWords, type Case, type CaseRequests, type Tried } from "./caseTrial";

const CODE = "fn next_batch(jobs: &[Job], size: usize) -> &[Job] { &jobs[..size] }";
const FIXED = "fn next_batch(jobs: &[Job], size: usize) -> &[Job] { &jobs[..size.min(jobs.len())] }";
const one = (name: string): Case => ({ name, input: "3 jobs", trial: { call: name } });
const broke = (says = "Panics: out of range"): Tried => ({ outcome: "broke", says });
const fine: Tried = { outcome: "returned", says: "Returns 3 jobs" };

function trialWith(over: Partial<CaseRequests>) {
  const requests = {
    cases: vi.fn<CaseRequests["cases"]>(async () => [one("Too many"), one("As many"), { name: "Two at once", input: "", cannot: "It needs a database" }]),
    tryCase: vi.fn<CaseRequests["tryCase"]>(async ({ code }, { name, cannot }) => (cannot ? { outcome: "not_run", says: `Not run. ${cannot}.` } : name === "Too many" && code === CODE ? broke() : fine)),
    fix: vi.fn<CaseRequests["fix"]>(async () => ({ round: 1, rounds_left: 2, state: "passes", code: FIXED, failure: null })),
    ...over,
  };
  return { requests, trial: new CaseTrial({ language: "rust", code: CODE, elsewhere: "" }, requests) };
}

describe("a trial", () => {
  it("counts what broke, and runs the same cases again on the change that was taken", async () => {
    const { trial, requests } = trialWith({});
    await trial.start();
    expect(trialWords(trial.now()).head).toBe("1 of 3 cases breaks this function");
    await trial.findFix();
    expect(vi.mocked(requests.fix).mock.calls[0][1]).toEqual([{ case: one("Too many"), says: "Panics: out of range" }]);
    expect(trial.now().fix).toEqual({ step: "ready", code: FIXED });
    await trial.again(FIXED, true);
    expect(trialWords(trial.now()).head).toBe("Nothing breaks any more");
    expect(requests.cases).toHaveBeenCalledTimes(1);
  });

  it("has a case that did not build written once more, and leaves it as not run when that does not build either", async () => {
    const unbuilt: Tried = { outcome: "not_run", says: "Not run.", setup_error: "cannot find type `Job`" };
    const { trial, requests } = trialWith({ cases: vi.fn(async () => [one("Too many")]), tryCase: vi.fn(async () => unbuilt) });
    await trial.start();
    expect(requests.cases).toHaveBeenCalledTimes(2);
    expect(vi.mocked(requests.cases).mock.calls[1][1]).toEqual([{ case: one("Too many"), error: "cannot find type `Job`" }]);
    expect(trial.now().rows[0].tried).toEqual(unbuilt);
    expect(trialWords(trial.now()).head).toBe("None of these could be tried");
  });

  it("gives up on a fix after three rounds, telling each what the one before still broke on", async () => {
    const { trial, requests } = trialWith({ fix: vi.fn(async () => ({ round: 1, rounds_left: 0, state: "still_failing" as const, code: "x", failure: "Too many: Panics: out of range" })) });
    await trial.start();
    await trial.findFix();
    expect(requests.fix).toHaveBeenCalledTimes(3);
    expect(vi.mocked(requests.fix).mock.calls[2][2]).toHaveLength(2);
    expect(trial.now().fix).toEqual({ step: "failed", why: "3 changes were tried and none of them held. The last one still broke on Too many: Panics: out of range" });
  });

  it("drops the answer to a fix that was stopped", async () => {
    let answer = () => {};
    const { trial } = trialWith({ fix: () => new Promise((resolve) => (answer = () => resolve({ round: 1, rounds_left: 2, state: "passes", code: FIXED, failure: null }))) });
    await trial.start();
    const asked = trial.findFix();
    trial.dropFix();
    answer();
    await asked;
    expect(trial.now().fix).toBeNull();
  });

  it("puts only what was seen to happen in the table", async () => {
    const { trial } = trialWith({});
    await trial.start();
    expect(tableRows(trial.now().rows)).toEqual([
      ["Too many", "Panics: out of range"],
      ["As many", "Returns 3 jobs"],
    ]);
  });
});

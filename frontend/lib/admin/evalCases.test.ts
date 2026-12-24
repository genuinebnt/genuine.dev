import { describe, expect, it } from "vitest";
import { countByState, verdictOf, type EvalCase, type RunTest } from "./evalCases";

const make = (state: EvalCase["state"]): EvalCase => ({ id: state, cause: "gave_up", words: "", prompt: "", expectation: "", state, said_wrong: false, created_at: "" });

describe("countByState", () => {
  it("counts proposed and kept cases and leaves dismissed ones out of both", () => {
    expect(countByState([make("proposed"), make("kept"), make("dismissed"), make("proposed")])).toEqual({ proposed: 2, kept: 1 });
  });
});

describe("verdictOf", () => {
  const test = { id: "t", source_run: "r", prompt: "", calls: 1, created_at: "" };

  it("says what a pass means: a run drafted from a failure passes by ending another way, one saved by hand by staying the same", () => {
    expect(verdictOf({ ...test, cause: "budget:steps", result: "passes" }).says).toBe("it no longer ends that way");
    expect(verdictOf({ ...test, cause: null, result: "passes" }).says).toBe("it goes as it did when you saved it");
  });

  it("repeats the server's reason for every other result", () => {
    const changed: RunTest = { ...test, cause: null, result: "changed", what: "`docs.append_text` now asks you first" };
    expect(verdictOf(changed)).toEqual({ chip: "changed", tone: "w", says: "`docs.append_text` now asks you first" });
  });
});

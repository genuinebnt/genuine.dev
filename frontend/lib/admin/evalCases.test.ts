import { describe, expect, it } from "vitest";
import { countByState, type EvalCase } from "./evalCases";

const make = (state: EvalCase["state"]): EvalCase => ({ id: state, cause: "gave_up", words: "", prompt: "", expectation: "", state, created_at: "" });

describe("countByState", () => {
  it("counts proposed and kept cases and leaves dismissed ones out of both", () => {
    expect(countByState([make("proposed"), make("kept"), make("dismissed"), make("proposed")])).toEqual({ proposed: 2, kept: 1 });
  });
});

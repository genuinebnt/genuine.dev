import { describe, expect, it } from "vitest";
import { judge } from "./outcomes";

describe("judge", () => {
  it("says nothing before ten decisions", () => {
    expect(judge([{ kind: "Shorten", accepted: 0, rejected: 9 }])[0]).toMatchObject({ decided: 9, verdict: "too-early" });
  });

  it("marks a kind accepted under 30% of the time as below the bar", () => {
    expect(judge([{ kind: "Tone", accepted: 2, rejected: 18 }])[0]).toMatchObject({ rate: 0.1, verdict: "below" });
  });

  it("keeps a kind at the bar and orders the most decided first", () => {
    const rows = judge([
      { kind: "A", accepted: 3, rejected: 7 },
      { kind: "B", accepted: 20, rejected: 5 },
    ]);
    expect(rows.map((row) => [row.kind, row.verdict])).toEqual([["B", "keep"], ["A", "keep"]]);
  });
});

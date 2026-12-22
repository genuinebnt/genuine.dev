import { describe, expect, it } from "vitest";
import { judge, judgeAgents, type AgentOutcomes } from "./outcomes";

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

describe("judging the assistant's agents", () => {
  const agent = (over: Partial<AgentOutcomes> = {}): AgentOutcomes => ({ agent: "assistant", accepted: 8, rejected: 4, cost_usd: 0.4, accepted_before: 10, cost_before_usd: 0.4, ...over });
  const verdict = (over: Partial<AgentOutcomes>) => judgeAgents([agent(over)])[0].verdict;

  it("prices one accepted proposal, and says nothing when the cost is unknown or none was accepted", () => {
    expect(judgeAgents([agent()])[0].each).toBeCloseTo(0.05);
    expect(judgeAgents([agent({ cost_usd: null })])[0].each).toBeNull();
    expect(judgeAgents([agent({ accepted: 0, rejected: 12 })])[0].each).toBeNull();
  });

  it("flags an agent below the bar, or twice as dear as the month before, but only after enough decisions", () => {
    expect(verdict({})).toBe("keep");
    expect(verdict({ accepted: 2, rejected: 10 })).toBe("below");
    expect(verdict({ cost_usd: 0.64 })).toBe("dearer");
    expect(verdict({ cost_usd: 0.64, cost_before_usd: null })).toBe("keep");
    expect(verdict({ accepted: 1, rejected: 2 })).toBe("too-early");
  });
});

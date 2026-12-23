import { describe, expect, it } from "vitest";
import { keptRows, type AgentOutcomes, type KindOutcomes } from "./outcomes";

const kinds = (...rows: KindOutcomes[]) => keptRows({ days: 30, kinds: rows, agents: [] });

describe("what was kept", () => {
  it("counts every preset as a rewrite and names the rest, most decided first", () => {
    const rows = kinds({ kind: "Shorten", accepted: 2, rejected: 1 }, { kind: "Fix tone", accepted: 1, rejected: 0 }, { kind: "Write a block", accepted: 7, rejected: 2 });
    expect(rows.map((row) => [row.label, row.kept, row.decided])).toEqual([["Blocks and drawings", 7, 9], ["Rewrites", 3, 4]]);
  });

  it("doubts what is kept under 30% of the time, but only after ten decisions", () => {
    expect(kinds({ kind: "Suggest", accepted: 0, rejected: 9 })[0].doubt).toBeNull();
    expect(kinds({ kind: "Suggest", accepted: 2, rejected: 8 })[0].doubt).toBe("Few were worth keeping");
    expect(kinds({ kind: "Suggest", accepted: 3, rejected: 7 })[0].doubt).toBeNull();
  });

  it("doubts an agent that costs twice what it did the month before", () => {
    const doubt = (over: Partial<AgentOutcomes>) =>
      keptRows({ days: 30, kinds: [], agents: [{ agent: "assistant", accepted: 8, rejected: 4, cost_usd: 0.64, accepted_before: 10, cost_before_usd: 0.4, ...over }] })[0].doubt;
    expect(doubt({})).toBe("Each cost twice last month’s");
    expect(doubt({ cost_usd: 0.4 })).toBeNull();
    expect(doubt({ cost_before_usd: null })).toBeNull();
    expect(doubt({ accepted: 2, rejected: 1 })).toBeNull();
  });
});

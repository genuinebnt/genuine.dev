import { describe, expect, it } from "vitest";
import { spendBars } from "./aiSpend";

describe("spendBars", () => {
  it("orders by cost and sizes each bar against the largest", () => {
    const bars = spendBars([
      { feature: "review", calls: 4, cost_usd: 1 },
      { feature: "edit", calls: 9, cost_usd: 2 },
    ]);
    expect(bars.map((bar) => [bar.feature, bar.percent])).toEqual([["edit", 100], ["review", 50]]);
  });

  it("gives an unpriced feature no bar, and no bars at all when nothing is priced", () => {
    expect(spendBars([{ feature: "local", calls: 3, cost_usd: 0 }])[0].percent).toBe(0);
  });

  it("breaks a tie on cost by the number of calls", () => {
    const bars = spendBars([
      { feature: "a", calls: 1, cost_usd: 0 },
      { feature: "b", calls: 5, cost_usd: 0 },
    ]);
    expect(bars.map((bar) => bar.feature)).toEqual(["b", "a"]);
  });
});

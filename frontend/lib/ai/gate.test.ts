import { describe, expect, it } from "vitest";
import { budgetHint, reasonFor, stateOf, type AiAvailability } from "./gate";

const availability: AiAvailability = {
  model: "claude-sonnet",
  monthly_cap_cents: 1000,
  spent_cents: 120,
  selection_only: false,
  assistant_reads: { pictures: true, pdf: true },
  listener: null,
  features: [
    { feature: "rewrite", state: "ready" },
    { feature: "continue", state: "switched-off" },
  ],
};

describe("ai gate", () => {
  it("waits for the server instead of guessing", () => {
    expect(stateOf(null, false, "rewrite")).toBe("checking");
    expect(stateOf(null, true, "rewrite")).toBe("unreachable");
  });

  it("treats a feature the server did not list as unavailable", () => {
    expect(stateOf(availability, true, "brief")).toBe("switched-off");
    expect(stateOf(availability, true, "rewrite")).toBe("ready");
  });

  it("explains every state that blocks a call and none that allows one", () => {
    expect(reasonFor("no-key")).toMatch(/Settings → AI/);
    expect(reasonFor("cap-reached")).toMatch(/budget/);
    expect(reasonFor("ready")).toBeNull();
    expect(reasonFor("checking")).toBeNull();
  });

  it("shows whole dollars for the cap and cents for the spend", () => {
    expect(budgetHint(availability)).toBe("$1.20 of $10 used this month");
  });
});

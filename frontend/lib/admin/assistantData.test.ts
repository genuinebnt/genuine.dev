import { describe, expect, it } from "vitest";
import { choiceOf, dayChoices, monthChoices, monthsOf } from "./assistantData";

describe("keep times", () => {
  it("offers the usual ones", () => {
    expect(monthChoices(null).map((choice) => choice.label)).toEqual(["Always", "12 months", "6 months"]);
    expect(dayChoices(30).map((choice) => choice.label)).toEqual(["7 days", "30 days", "90 days"]);
  });

  it("keeps a stored one that is not among them, in its place", () => {
    expect(monthChoices(1).map((choice) => choice.label)).toEqual(["Always", "12 months", "6 months", "1 month"]);
    expect(dayChoices(14).map((choice) => choice.value)).toEqual(["7", "14", "30", "90"]);
  });

  it("reads a choice back as what was stored", () => {
    for (const months of [null, 6, 12, 18]) expect(monthsOf(choiceOf(months))).toBe(months);
  });
});

import { describe, expect, it } from "vitest";
import { currentSection, minutesLeft, sectionStates, stepSection, timeLeft } from "./postOutline";

describe("currentSection", () => {
  it("is none before the first heading reaches the reading line", () => {
    expect(currentSection([400, 900], 120)).toBe(-1);
  });

  it("is the last heading above the reading line", () => {
    expect(currentSection([-800, -20, 110, 600], 120)).toBe(2);
  });
});

describe("sectionStates", () => {
  it("marks sections before the current one read and the rest ahead", () => {
    expect(sectionStates(4, 2)).toEqual(["read", "read", "on", "ahead"]);
  });

  it("marks everything ahead before the first section", () => {
    expect(sectionStates(2, -1)).toEqual(["ahead", "ahead"]);
  });
});

describe("stepSection", () => {
  it("moves within the outline and stops at its ends", () => {
    expect(stepSection(-1, 1, 3)).toBe(0);
    expect(stepSection(2, 1, 3)).toBeNull();
    expect(stepSection(0, -1, 3)).toBeNull();
  });
});

describe("minutesLeft", () => {
  it("rounds to the nearest minute and keeps one until the end", () => {
    expect(minutesLeft(18, 38)).toBe(11);
    expect(minutesLeft(18, 99.5)).toBe(1);
    expect(minutesLeft(18, 100)).toBe(0);
  });

  it("says a finished post is done, not that no minutes are left", () => {
    expect(timeLeft(18, 38)).toBe("11 min left");
    expect(timeLeft(18, 100)).toBe("Done");
  });
});

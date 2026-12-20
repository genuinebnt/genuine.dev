import { describe, expect, it } from "vitest";
import { AWAY_AFTER_PX, stepChromeAway } from "./chromeAway";

describe("stepChromeAway", () => {
  it("keeps the header while the reader is still near the top", () => {
    expect(stepChromeAway("up", 0, AWAY_AFTER_PX - 10).away).toBe(false);
  });

  it("moves the header away on scrolling down past its own height", () => {
    expect(stepChromeAway("up", 300, 400).away).toBe(true);
  });

  it("brings the header back on the first scroll up", () => {
    expect(stepChromeAway("down", 900, 880).away).toBe(false);
  });

  it("ignores jitter so a held finger does not flicker the header", () => {
    expect(stepChromeAway("down", 900, 897).away).toBe(true);
  });
});

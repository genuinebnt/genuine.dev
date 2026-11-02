import { describe, expect, it } from "vitest";
import { behindRhythm, cadenceLabel } from "./contentTools";

describe("cadenceLabel", () => {
  it("names the gap and the usual rhythm", () => {
    expect(cadenceLabel({ days_since_last: 9, usual_gap_days: 7 })).toBe("last post 9 days ago · usual rhythm 7");
  });

  it("says only what is known when there is no rhythm yet", () => {
    expect(cadenceLabel({ days_since_last: 1, usual_gap_days: null })).toBe("last post 1 day ago");
    expect(cadenceLabel({ days_since_last: null, usual_gap_days: null })).toBe("no posts published yet");
  });
});

describe("behindRhythm", () => {
  it("is true only once the gap passes the usual one", () => {
    expect(behindRhythm({ days_since_last: 9, usual_gap_days: 7 })).toBe(true);
    expect(behindRhythm({ days_since_last: 7, usual_gap_days: 7 })).toBe(false);
    expect(behindRhythm({ days_since_last: 30, usual_gap_days: null })).toBe(false);
  });
});

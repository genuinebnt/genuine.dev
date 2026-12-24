import { describe, expect, it } from "vitest";
import { sinceDay, sinceVisit, visitAt } from "./lastVisit";

const on = (day: number, hour: number, month = 11) => new Date(2026, month, day, hour).getTime();

describe("visitAt", () => {
  it("knows no earlier visit the first time", () => {
    expect(visitAt(null, on(24, 9))).toEqual({ seen: on(24, 9), since: null });
  });

  it("counts from the last day the reader was here, all through the new day", () => {
    const morning = visitAt({ seen: on(21, 20), since: null }, on(24, 9));
    expect(morning.since).toBe(on(21, 20));
    expect(visitAt(morning, on(24, 18)).since).toBe(on(21, 20));
  });

  it("does not take reading past midnight for a new visit", () => {
    const late = new Date(2026, 11, 23, 23, 50).getTime();
    expect(visitAt({ seen: late, since: on(20, 9) }, late + 20 * 60_000).since).toBe(on(20, 9));
  });
});

describe("sinceDay", () => {
  // 24 December 2026 is a Thursday.
  it("says yesterday, a weekday, then a date", () => {
    expect(sinceDay({ since: on(23, 22), now: on(24, 9) })).toBe("yesterday");
    expect(sinceDay({ since: on(21, 9), now: on(24, 9) })).toBe("Monday");
    expect(sinceDay({ since: on(17, 9), now: on(24, 9) })).toBe("17 Dec");
    expect(sinceDay({ since: new Date(2025, 10, 3).getTime(), now: on(24, 9) })).toBe("3 Nov 2025");
  });

  it("fits in a sentence", () => {
    expect(sinceVisit({ since: on(23, 22), now: on(24, 9) })).toBe("since you were here yesterday");
    expect(sinceVisit({ since: on(21, 22), now: on(24, 9) })).toBe("since you were here on Monday");
  });
});

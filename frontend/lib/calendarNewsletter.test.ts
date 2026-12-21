import { describe, expect, it } from "vitest";
import { digestDays } from "./calendarNewsletter";

describe("digest days", () => {
  const first = new Date(2026, 11, 22, 8).toISOString();

  it("repeats a weekly digest every seven days up to the end", () => {
    expect([...digestDays(first, "weekly", "2027-01-12").keys()]).toEqual(["2026-12-22", "2026-12-29", "2027-01-05", "2027-01-12"]);
  });

  it("repeats a monthly digest on the same day of each month", () => {
    expect([...digestDays(first, "monthly", "2027-02-28").keys()]).toEqual(["2026-12-22", "2027-01-22", "2027-02-22"]);
  });

  it("shows nothing for a send time it cannot read", () => {
    expect(digestDays("soon", "weekly", "2027-01-01").size).toBe(0);
  });
});

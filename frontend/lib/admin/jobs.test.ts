import { describe, expect, it } from "vitest";
import { nearTime, tookInWords } from "./jobs";

describe("nearTime", () => {
  const now = new Date(2026, 11, 22, 12, 0, 0);
  const at = (day: number, hour: number, minute = 0, second = 0) => new Date(2026, 11, day, hour, minute, second).toISOString();

  it("counts seconds and minutes within the hour, both ways", () => {
    expect(nearTime(at(22, 11, 59, 48), now)).toBe("12 s ago");
    expect(nearTime(at(22, 12, 0, 18), now)).toBe("in 18 s");
    expect(nearTime(at(22, 12, 20), now)).toBe("in 20 min");
  });

  it("names the day next to today and dates the rest", () => {
    expect(nearTime(at(22, 3, 10), now)).toMatch(/^today /);
    expect(nearTime(at(23, 3, 10), now)).toMatch(/^tomorrow /);
    expect(nearTime(at(21, 3, 10), now)).toMatch(/^yesterday /);
    expect(nearTime(at(31, 10), now)).not.toMatch(/today|tomorrow|ago|in /);
  });
});

describe("tookInWords", () => {
  it("rounds to what matters", () => {
    expect([40, 1200, 48_000, 200_000].map(tookInWords)).toEqual(["under 1 s", "1 s", "48 s", "3 min"]);
  });
});

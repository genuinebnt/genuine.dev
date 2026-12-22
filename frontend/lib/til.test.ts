import { describe, expect, it } from "vitest";
import { inWeek, noteWeeks } from "./til";

describe("noteWeeks", () => {
  it("counts each note in the week it is dated, the newest week ending today", () => {
    const weeks = noteWeeks([{ date: "2026-12-22" }, { date: "2026-12-16" }, { date: "2026-12-15" }, { date: null }], "2026-12-22", 3);
    expect(weeks.map((week) => week.count)).toEqual([0, 1, 2]);
    expect(weeks[2]).toMatchObject({ from: "2026-12-16", to: "2026-12-22" });
  });

  it("leaves out notes older than the strip", () => {
    expect(noteWeeks([{ date: "2026-01-01" }], "2026-12-22", 2).every((week) => week.count === 0)).toBe(true);
  });

  it("agrees with inWeek at both ends", () => {
    const week = { from: "2026-12-16", to: "2026-12-22", count: 0 };
    expect([inWeek("2026-12-16", week), inWeek("2026-12-22", week), inWeek("2026-12-23", week), inWeek(null, week)]).toEqual([true, true, false, false]);
  });
});

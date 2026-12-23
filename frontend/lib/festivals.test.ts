import { describe, expect, it } from "vitest";
import { DEFAULT_FESTIVALS, FESTIVALS, dayOfYear, daysUntil, festivalOn, isInSeason, seasonLength, yearAhead, type FestivalSettings } from "./festivals";

const having = (change: Partial<FestivalSettings["seasons"]>): FestivalSettings => ({ ...DEFAULT_FESTIVALS, seasons: { ...DEFAULT_FESTIVALS.seasons, ...change } });

describe("a season", () => {
  it("holds both of its ends", () => {
    const season = { on: true, from: "12-01", to: "12-26" };
    expect(["11-30", "12-01", "12-26", "12-27"].map((day) => isInSeason(season, day))).toEqual([false, true, true, false]);
  });

  it("runs over New Year", () => {
    const season = { on: true, from: "12-27", to: "01-03" };
    expect(["12-31", "01-01", "01-03", "01-04"].map((day) => isInSeason(season, day))).toEqual([true, true, true, false]);
    expect(seasonLength(season)).toBe(8);
  });

  it("counts the days until it starts, over New Year too", () => {
    expect(daysUntil("12-23", "12-27")).toBe(4);
    expect(daysUntil("12-23", "01-03")).toBe(11);
  });

  it("knows a day no month has", () => {
    expect(dayOfYear("02-30")).toBeNaN();
    expect(dayOfYear("02-29")).toBe(59);
  });
});

describe("the festival that shows", () => {
  it("is the shorter one where two overlap", () => {
    const settings = having({ new_year: { on: true, from: "12-24", to: "12-25" } });
    expect(festivalOn(settings, "12-24")).toBe("new_year");
    expect(festivalOn(settings, "12-26")).toBe("christmas");
  });

  it("is none when it, or all of them, are switched off", () => {
    expect(festivalOn(having({ christmas: { on: false, from: "12-01", to: "12-26" } }), "12-24")).toBeNull();
    expect(festivalOn({ ...DEFAULT_FESTIVALS, on: false }, "12-24")).toBeNull();
  });
});

describe("the year ahead", () => {
  it("starts with this month and cuts a season where a shorter one shows", () => {
    const settings = having({ new_year: { on: true, from: "12-24", to: "12-25" } });
    expect(yearAhead(settings, "12-23")).toEqual([
      { festival: "christmas", from: 0, days: 23 },
      { festival: "new_year", from: 23, days: 2 },
      { festival: "christmas", from: 25, days: 1 },
    ]);
  });

  it("shows every festival that is on, whatever month it is", () => {
    for (const today of ["01-15", "06-01", "12-31"]) expect(new Set(yearAhead(DEFAULT_FESTIVALS, today).map((part) => part.festival))).toEqual(new Set(FESTIVALS));
  });
});

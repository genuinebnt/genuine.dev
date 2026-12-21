import { describe, expect, it } from "vitest";
import { parseWhen, presetDates } from "./naturalDate";

// Monday 21 December 2026, 14:30.
const now = new Date(2026, 11, 21, 14, 30);

describe("parseWhen", () => {
  it("reads the board's own example", () => {
    expect(parseWhen("tomorrow 9:00", now)).toEqual({ date: "2026-12-22", time: "09:00" });
  });

  it("reads days with no time as a date alone, so the field keeps its time", () => {
    expect(parseWhen("today", now)).toEqual({ date: "2026-12-21", time: null });
    expect(parseWhen("Tomorrow", now)).toEqual({ date: "2026-12-22", time: null });
    expect(parseWhen("yesterday", now)).toEqual({ date: "2026-12-20", time: null });
  });

  it("reads am and pm, noon and midnight", () => {
    expect(parseWhen("today 9am", now)?.time).toBe("09:00");
    expect(parseWhen("today 12am", now)?.time).toBe("00:00");
    expect(parseWhen("today 12:15 pm", now)?.time).toBe("12:15");
    expect(parseWhen("today 5:30pm", now)?.time).toBe("17:30");
    expect(parseWhen("friday at noon", now)).toEqual({ date: "2026-12-25", time: "12:00" });
    expect(parseWhen("tomorrow midnight", now)?.time).toBe("00:00");
  });

  it("reads a 24-hour time and a bare hour after 'at'", () => {
    expect(parseWhen("tomorrow 21:05", now)?.time).toBe("21:05");
    expect(parseWhen("tomorrow at 7", now)?.time).toBe("07:00");
  });

  it("takes a time alone to mean today", () => {
    expect(parseWhen("18:30", now)).toEqual({ date: "2026-12-21", time: "18:30" });
  });

  it("reads a weekday as the coming one, today included, and 'next' as the one in next week", () => {
    expect(parseWhen("tue", now)?.date).toBe("2026-12-22");
    expect(parseWhen("monday", now)?.date).toBe("2026-12-21");
    expect(parseWhen("next tue", now)?.date).toBe("2026-12-29");
    expect(parseWhen("next monday", now)?.date).toBe("2026-12-28");
    expect(parseWhen("next sunday", now)?.date).toBe("2027-01-03");
    expect(parseWhen("thurs 8:00", now)).toEqual({ date: "2026-12-24", time: "08:00" });
  });

  it("reads counts of days, weeks and months, and hours from now", () => {
    expect(parseWhen("in 3 days", now)?.date).toBe("2026-12-24");
    expect(parseWhen("in 2 weeks", now)?.date).toBe("2027-01-04");
    expect(parseWhen("2 weeks from now", now)?.date).toBe("2027-01-04");
    expect(parseWhen("in 1 month", now)?.date).toBe("2027-01-21");
    expect(parseWhen("in 2 hours", now)).toEqual({ date: "2026-12-21", time: "16:30" });
    expect(parseWhen("in 12 hours", now)).toEqual({ date: "2026-12-22", time: "02:30" });
  });

  it("keeps the end of a short month when a month is added", () => {
    expect(parseWhen("in 1 month", new Date(2027, 0, 31))?.date).toBe("2027-02-28");
  });

  it("reads written dates, day first, and moves a passed one to next year", () => {
    expect(parseWhen("24 dec", now)?.date).toBe("2026-12-24");
    expect(parseWhen("Dec 24th", now)?.date).toBe("2026-12-24");
    expect(parseWhen("5 january 9:00", now)).toEqual({ date: "2027-01-05", time: "09:00" });
    expect(parseWhen("3 apr 2028", now)?.date).toBe("2028-04-03");
    expect(parseWhen("3/4", now)?.date).toBe("2027-04-03");
    expect(parseWhen("2026-12-24 18:30", now)).toEqual({ date: "2026-12-24", time: "18:30" });
  });

  it("reads a day with no year as the latest one not in the future when looking back", () => {
    expect(parseWhen("10 dec", now, "back")?.date).toBe("2026-12-10");
    expect(parseWhen("24 dec", now, "back")?.date).toBe("2025-12-24");
    expect(parseWhen("10 dec", now)?.date).toBe("2027-12-10");
  });

  it("refuses what is not a date, and days that do not exist", () => {
    expect(parseWhen("", now)).toBeNull();
    expect(parseWhen("soonish", now)).toBeNull();
    expect(parseWhen("30 feb", now)).toBeNull();
    expect(parseWhen("tomorrow 25:00", now)).toBeNull();
    expect(parseWhen("tomorrow 13pm", now)).toBeNull();
  });
});

describe("presetDates", () => {
  it("gives today, tomorrow and Tuesday of next week, and yesterday and a week ago for a since field", () => {
    expect(presetDates(now)).toEqual({ today: "2026-12-21", tomorrow: "2026-12-22", nextTuesday: "2026-12-29", yesterday: "2026-12-20", weekAgo: "2026-12-14" });
  });
});

import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_TIME_SETTINGS, dayKey, formatDateTime, formatDay, formatMonth, formatTime, formatWallTime, formatWeekday, monthName, setTimeSettings,
  weekColumn, weekOrder, weekStartDay, weekdayName,
} from "./dates";

afterEach(() => setTimeSettings(DEFAULT_TIME_SETTINGS));

const LATE = "2026-12-20T23:30:00Z";

describe("formatDay", () => {
  it("writes a calendar day by the owner's style, without a zone moving it", () => {
    expect(formatDay("2026-12-20")).toBe("20 Dec");
    expect(formatDay("2026-12-20", { year: "always", weekday: "short" })).toBe("Sun 20 Dec 2026");
    expect(formatDay("2026-12-20", { month: "long" })).toBe("20 December");
    setTimeSettings({ ...DEFAULT_TIME_SETTINGS, date_style: "iso", time_zone: "Asia/Kolkata" });
    expect(formatDay("2026-12-20")).toBe("2026-12-20");
  });

  it("leaves the year out of the current year only when asked to", () => {
    const now = "2026-06-01T00:00:00Z";
    expect(formatDay("2026-12-20", { year: "auto", now })).toBe("20 Dec");
    expect(formatDay("2025-12-20", { year: "auto", now })).toBe("20 Dec 2025");
  });

  it("shows an instant in UTC until the owner chooses a zone, then in that zone", () => {
    expect(formatDay(LATE)).toBe("20 Dec");
    setTimeSettings({ ...DEFAULT_TIME_SETTINGS, time_zone: "Asia/Kolkata" });
    expect(formatDay(LATE)).toBe("21 Dec");
    expect(formatTime(LATE)).toBe("05:00");
  });

  it("answers an empty string for a value that is not a date", () => {
    expect(formatDay("soon")).toBe("");
    expect(formatTime(Number.NaN)).toBe("");
  });

  it("falls back instead of throwing on a zone the browser does not know", () => {
    setTimeSettings({ ...DEFAULT_TIME_SETTINGS, time_zone: "Not/AZone" });
    expect(formatDay(LATE)).toBe("20 Dec");
  });
});

describe("formatTime and formatDateTime", () => {
  it("honours the 12-hour clock, noon and midnight included", () => {
    setTimeSettings({ ...DEFAULT_TIME_SETTINGS, clock: "12h" });
    expect(formatTime("2026-12-20T00:05:00Z")).toBe("12:05 AM");
    expect(formatTime("2026-12-20T12:00:00Z")).toBe("12:00 PM");
    expect(formatTime("2026-12-20T15:07:00Z")).toBe("3:07 PM");
  });

  it("puts the day and the time together, and a date-only value has no time", () => {
    expect(formatDateTime("2026-12-20T09:05:00Z")).toBe("20 Dec · 09:05");
    expect(formatDateTime("2026-12-20")).toBe("20 Dec");
  });
});

describe("months, weeks and keys", () => {
  it("names months and weekdays, and writes a month as 2026-12 for ISO readers", () => {
    expect(monthName(12)).toBe("December");
    expect(weekdayName(0)).toBe("Sun");
    expect(formatMonth(2026, 12)).toBe("December 2026");
    setTimeSettings({ ...DEFAULT_TIME_SETTINGS, date_style: "iso" });
    expect(formatMonth(2026, 12)).toBe("2026-12");
  });

  it("orders the week from the day the owner picked", () => {
    expect(weekStartDay()).toBe(1);
    expect(weekOrder()).toEqual([1, 2, 3, 4, 5, 6, 0]);
    setTimeSettings({ ...DEFAULT_TIME_SETTINGS, week_start: "sunday" });
    expect(weekOrder()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    setTimeSettings({ ...DEFAULT_TIME_SETTINGS, week_start: "saturday" });
    expect(weekColumn(6)).toBe(0);
    expect(weekColumn(5)).toBe(6);
  });

  it("keys an instant by its day in the zone it is shown in", () => {
    expect(dayKey(LATE)).toBe("2026-12-20");
    setTimeSettings({ ...DEFAULT_TIME_SETTINGS, time_zone: "Asia/Kolkata" });
    expect(dayKey(LATE)).toBe("2026-12-21");
  });
});

describe("formatWallTime and formatWeekday", () => {
  it("writes a clock time on the 24-hour or 12-hour clock", () => {
    expect(formatWallTime(9, 5)).toBe("09:05");
    setTimeSettings({ ...DEFAULT_TIME_SETTINGS, clock: "12h" });
    expect(formatWallTime(0, 5)).toBe("12:05 AM");
    expect(formatWallTime(15, 30)).toBe("3:30 PM");
  });

  it("names the weekday in the zone the instant is shown in", () => {
    // 23:30 UTC on Sunday 20 Dec is already Monday 21 Dec in Kolkata.
    expect(formatWeekday(LATE)).toBe("Sun");
    setTimeSettings({ ...DEFAULT_TIME_SETTINGS, time_zone: "Asia/Kolkata" });
    expect(formatWeekday(LATE)).toBe("Mon");
  });
});

describe("a preview with settings of its own", () => {
  it("formats by the given settings and leaves the saved ones alone", () => {
    const iso = { ...DEFAULT_TIME_SETTINGS, date_style: "iso" as const, week_start: "saturday" as const };
    expect(formatDay(LATE, { settings: iso })).toBe("2026-12-20");
    expect(weekOrder(iso)[0]).toBe(6);
    expect(formatDay(LATE)).toBe("20 Dec");
  });
});

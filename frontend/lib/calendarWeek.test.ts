import { describe, expect, it } from "vitest";
import { HOUR_PX, agendaHours, calendarLink, clock, drawnMinutes, ghostSlots, hours, laneLayout, liftAt, minutesAt, offsetOf, slotBands, timeOnDayAt } from "./calendarWeek";

// Local-time slot: UTC hours shift with the machine's zone, so the tests build slots from local time.
const localSlotFor = (weekday: number, hour: number) => {
  const at = new Date(2024, 0, weekday, hour);
  return { weekday: at.getUTCDay() || 7, hour: at.getUTCHours(), lift_percent: 18 };
};

describe("week view maths", () => {
  it("places 09:00 two hours below the first hour", () => {
    expect(offsetOf(9 * 60)).toBe(2 * HOUR_PX);
  });

  it("keeps a time before the first hour at the top edge", () => {
    expect(offsetOf(5 * 60)).toBe(0);
  });

  it("snaps a pointer position to a quarter hour", () => {
    expect(minutesAt(2 * HOUR_PX + 2)).toBe(9 * 60);
    expect(minutesAt(2 * HOUR_PX + HOUR_PX * 0.3)).toBe(9 * 60 + 15);
  });

  it("never lets a drop land outside the drawn hours", () => {
    expect(minutesAt(-80)).toBe(7 * 60);
    expect(minutesAt(10_000)).toBe(20 * 60 + 45);
  });

  it("round-trips a time through a day", () => {
    const iso = timeOnDayAt("2026-12-24", 10 * 60 + 15);
    const at = new Date(iso);
    expect([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes()]).toEqual([2026, 11, 24, 10, 15]);
    expect(clock(10 * 60 + 15)).toBe("10:15");
  });

  it("finds the lift of the hour a post lands in", () => {
    const slots = [localSlotFor(4, 10)];
    expect(liftAt("2026-12-24", 10 * 60 + 30, slots)).toBe(18);
    expect(liftAt("2026-12-24", 11 * 60, slots)).toBeNull();
    expect(liftAt("2026-12-23", 10 * 60, slots)).toBeNull();
  });

  it("draws a band in the column of its weekday", () => {
    expect(slotBands([localSlotFor(2, 9)])).toEqual([{ column: 1, hour: 9, lift: 18 }]);
  });

  it("puts two posts that overlap side by side and leaves a later one alone", () => {
    expect(laneLayout([9 * 60, 9 * 60 + 30, 14 * 60])).toEqual([
      { lane: 0, lanes: 2 },
      { lane: 1, lanes: 2 },
      { lane: 0, lanes: 1 },
    ]);
  });
});

describe("ghost slots from the engine", () => {
  const finding = (kind: string, id: string) => ({ subject: { kind, id }, headline: "A post is due" });

  it("places a UTC slot on the local day and hour it falls on, and ignores other subjects", () => {
    const at = new Date(2026, 11, 29, 10);
    const utcId = `${at.toISOString().slice(0, 13)}:00`;
    const key = `${at.getFullYear()}-12-29`;
    expect(ghostSlots([finding("slot", utcId), finding("post", "raft")], [key])).toEqual([{ key, minutes: 10 * 60, headline: "A post is due" }]);
  });

  it("keeps a slot outside the drawn hours, which the grid shows at its edge", () => {
    const night = new Date(2026, 11, 29, 23, 30);
    const utcId = night.toISOString().slice(0, 16);
    expect(ghostSlots([finding("slot", utcId)], ["2026-12-29"])).toEqual([{ key: "2026-12-29", minutes: 23 * 60 + 30, headline: "A post is due" }]);
    expect(drawnMinutes(23 * 60 + 30)).toBe(20 * 60);
    expect(drawnMinutes(5 * 60)).toBe(7 * 60);
  });

  it("leaves out a slot outside the shown week", () => {
    expect(ghostSlots([finding("slot", "2026-12-29T10:00")], ["2027-01-05"])).toEqual([]);
  });
});

describe("the hours a day's agenda lists", () => {
  it("adds an hour outside the grid only when something is in it", () => {
    expect(agendaHours([])).toEqual(hours());
    expect(agendaHours([22, 5, 9])).toEqual([5, ...hours(), 22]);
  });
});

describe("a link into the Calendar", () => {
  it("asks for the week, on the local day of the moment it names", () => {
    const at = new Date(2026, 11, 24, 22, 30);
    expect(calendarLink(new URLSearchParams({ at: at.toISOString() }))).toEqual({ day: "2026-12-24" });
    expect(calendarLink(new URLSearchParams("view=week"))).toEqual({ day: null });
    expect(calendarLink(new URLSearchParams("at=never"))).toBeNull();
    expect(calendarLink(new URLSearchParams())).toBeNull();
  });
});

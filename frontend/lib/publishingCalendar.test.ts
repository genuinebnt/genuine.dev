import { describe, expect, it } from "vitest";
import type { AdminItem } from "./admin/types";
import {
  dayKey,
  eventsByDay,
  isoWeek,
  localSlot,
  monthWeeks,
  moveToDay,
  publishingStreak,
  slotTimeOn,
} from "./publishingCalendar";

function row(over: Partial<AdminItem>): AdminItem {
  return {
    slug: "a",
    title: "A",
    kind: "post",
    status: "published",
    published_at: null,
    scheduled_at: null,
    updated_at: new Date(2026, 9, 1).toISOString(),
    reading_min: 5,
    series: null,
    metadata: {},
    ...over,
  };
}

const TODAY = new Date(2026, 10, 1, 12); // Sunday 1 Nov 2026

describe("monthWeeks", () => {
  it("lays November 2026 out as six Monday-first weeks starting Oct 26", () => {
    const weeks = monthWeeks(2026, 10, new Map(), [], TODAY);
    expect(weeks).toHaveLength(6);
    expect(dayKey(weeks[0].days[0].date)).toBe("2026-10-26");
    expect(weeks[0].days[0].inMonth).toBe(false);
    expect(weeks[0].number).toBe(44);
    expect(weeks[0].days.find((d) => d.isToday)?.key).toBe("2026-11-01");
  });

  it("marks open future days on a best-slot weekday, never past or planned ones", () => {
    const tuesdayNineUtc = { weekday: 2, hour: 9, lift_percent: 31 };
    const tuesday = localSlot(tuesdayNineUtc).weekday;
    const events = eventsByDay(
      [row({ slug: "queued", status: "scheduled", scheduled_at: new Date(2026, 10, 10, 9).toISOString() })],
      () => "rust",
    );
    const days = monthWeeks(2026, 10, events, [tuesdayNineUtc], TODAY).flatMap((w) => w.days);
    const slotKeys = days.filter((d) => d.events.some((e) => e.kind === "slot")).map((d) => d.key);
    expect(slotKeys.every((k) => k >= "2026-11-01")).toBe(true);
    expect(slotKeys).not.toContain("2026-11-10");
    expect(days.filter((d) => (d.date.getDay() || 7) === tuesday && d.key > "2026-11-01" && d.key !== "2026-11-10").every((d) => slotKeys.includes(d.key))).toBe(true);
  });

  it("counts a week's published and scheduled posts", () => {
    const events = eventsByDay(
      [
        row({ slug: "a", published_at: new Date(2026, 9, 26, 10).toISOString() }),
        row({ slug: "b", published_at: new Date(2026, 9, 29, 10).toISOString() }),
      ],
      () => "",
    );
    expect(monthWeeks(2026, 10, events, [], TODAY)[0].planned).toBe(2);
  });
});

it("isoWeek follows ISO 8601 across the year boundary", () => {
  expect(isoWeek(new Date(2026, 0, 1))).toBe(1);
  expect(isoWeek(new Date(2027, 0, 1))).toBe(53);
});

describe("publishingStreak", () => {
  it("counts back from last month when nothing is out yet this month", () => {
    const rows = [8, 9].map((m) => row({ slug: `p${m}`, published_at: new Date(2026, m, 5).toISOString() }));
    expect(publishingStreak(rows, TODAY)).toBe(2);
  });

  it("breaks on a month with no post", () => {
    const rows = [7, 9].map((m) => row({ slug: `p${m}`, published_at: new Date(2026, m, 5).toISOString() }));
    expect(publishingStreak(rows, TODAY)).toBe(1);
  });
});

describe("dropping on a day", () => {
  it("keeps a rescheduled post's time of day", () => {
    const moved = new Date(moveToDay(new Date(2026, 10, 3, 9, 30).toISOString(), "2026-11-12"));
    expect([moved.getDate(), moved.getHours(), moved.getMinutes()]).toEqual([12, 9, 30]);
  });

  it("schedules a dropped draft at nine when the day has no best slot", () => {
    const at = new Date(slotTimeOn("2026-11-13", []));
    expect([at.getDate(), at.getHours()]).toEqual([13, 9]);
  });
});

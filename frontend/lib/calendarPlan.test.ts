import { describe, expect, it } from "vitest";
import type { AdminItem } from "./admin/types";
import { goalMeter, goalPhrase, planTheMonth, postsPerMonth, recentMonths } from "./calendarPlan";
import { eventsByDay, monthWeeks } from "./publishingCalendar";

const DEC = { year: 2026, month: 11 };
const TODAY = new Date(2026, 11, 20, 12);

function row(over: Partial<AdminItem>): AdminItem {
  return {
    slug: "a",
    title: "A",
    kind: "post",
    status: "draft",
    published_at: null,
    scheduled_at: null,
    updated_at: new Date(2026, 11, 1).toISOString(),
    reading_min: 5,
    series: null,
    metadata: {},
    ...over,
  };
}

describe("goalMeter", () => {
  it("fills live then scheduled segments and leaves the rest open", () => {
    const meter = goalMeter(4, 2, 1, DEC, TODAY);
    expect(meter.segments).toEqual(["live", "live", "scheduled", "open"]);
  });

  it("adds segments beyond the goal for extra posts and calls the month met", () => {
    const meter = goalMeter(2, 3, 0, DEC, TODAY);
    expect(meter.segments).toHaveLength(3);
    expect(meter.state).toBe("met");
  });

  it("is behind when the running month has fewer posts than the elapsed days call for", () => {
    expect(goalMeter(4, 1, 0, DEC, TODAY).state).toBe("behind");
    expect(goalMeter(4, 2, 0, DEC, TODAY).state).toBe("on pace");
  });

  it("reports a past month as missed and a future one as open, with no pace tick", () => {
    expect(goalMeter(2, 1, 0, { year: 2026, month: 9 }, TODAY)).toMatchObject({ state: "missed", tick: null });
    expect(goalMeter(2, 0, 0, { year: 2027, month: 0 }, TODAY)).toMatchObject({ state: "open", tick: null });
  });
});

it("spells the goal out up to ten", () => {
  expect(goalPhrase(3)).toBe("three a month");
  expect(goalPhrase(12)).toBe("12 a month");
});

describe("planTheMonth", () => {
  const slots = [{ weekday: 4, hour: 9, lift_percent: 18 }]; // Thursdays
  const weeks = monthWeeks(2026, 11, new Map(), slots, TODAY);

  it("puts the draft due soonest on the last best slot before its deadline", () => {
    const plan = planTheMonth(
      [row({ slug: "later", metadata: { due: "2026-12-31" } }), row({ slug: "sooner", metadata: { due: "2026-12-29" } })],
      weeks,
      slots,
      "2026-12-20",
    );
    expect(plan).toMatchObject({ slug: "sooner", dayKey: "2026-12-24" });
  });

  it("falls back to the draft touched last, on the next open best slot", () => {
    const plan = planTheMonth(
      [row({ slug: "old", updated_at: new Date(2026, 10, 1).toISOString() }), row({ slug: "fresh" })],
      weeks,
      slots,
      "2026-12-20",
    );
    expect(plan).toMatchObject({ slug: "fresh", dayKey: "2026-12-24" });
  });

  it("offers nothing without a draft or without an open best slot ahead", () => {
    expect(planTheMonth([], weeks, slots, "2026-12-20")).toBeNull();
    expect(planTheMonth([row({})], weeks, slots, "2027-01-30")).toBeNull();
  });

  it("skips a best-slot day that something already fills", () => {
    const events = eventsByDay([row({ slug: "x", status: "scheduled", scheduled_at: new Date(2026, 11, 24, 9).toISOString() })], () => "");
    const busy = monthWeeks(2026, 11, events, slots, TODAY);
    expect(planTheMonth([row({})], busy, slots, "2026-12-20")?.dayKey).toBe("2026-12-31");
  });
});

it("counts posts out or scheduled per month of the year", () => {
  const rows = [
    row({ slug: "a", status: "published", published_at: new Date(2026, 0, 5).toISOString() }),
    row({ slug: "b", status: "scheduled", scheduled_at: new Date(2026, 0, 20).toISOString() }),
    row({ slug: "c", status: "published", published_at: new Date(2025, 0, 5).toISOString() }),
  ];
  expect(postsPerMonth(rows, 2026)).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});

it("marks the last twelve months live, scheduled or empty", () => {
  const rows = [
    row({ slug: "a", status: "published", published_at: new Date(2026, 10, 5).toISOString() }),
    row({ slug: "b", status: "scheduled", scheduled_at: new Date(2026, 11, 22).toISOString() }),
  ];
  const marks = recentMonths(rows, TODAY);
  expect(marks).toHaveLength(12);
  expect(marks.slice(-2)).toEqual(["live", "scheduled"]);
  expect(marks.slice(0, 10).every((m) => m === "empty")).toBe(true);
});

import { describe, expect, it } from "vitest";
import type { AdminItem } from "./admin/types";
import { pushBack, seriesToSpread, spreadSeries } from "./calendarMoves";
import { dayKey } from "./publishingCalendar";

const row = (slug: string, status: AdminItem["status"], over: Partial<AdminItem> = {}): AdminItem => ({
  slug, title: slug, kind: "post", status, published_at: null, scheduled_at: null, updated_at: "2026-12-01T00:00:00Z", reading_min: 5, series: null, metadata: {}, ...over,
});
const at = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h).toISOString();

describe("push later ones back", () => {
  const rows = [
    row("early", "scheduled", { scheduled_at: at(2026, 12, 15) }),
    row("a", "scheduled", { scheduled_at: at(2026, 12, 22) }),
    row("b", "scheduled", { scheduled_at: at(2027, 1, 5) }),
    row("live", "published", { published_at: at(2026, 12, 23) }),
  ];

  it("moves this day's and every later scheduled post, in time order, keeping the time", () => {
    const moves = pushBack(rows, "2026-12-22", 7);
    expect(moves.map((m) => m.slug)).toEqual(["a", "b"]);
    expect(dayKey(new Date(moves[0].to))).toBe("2026-12-29");
    expect(new Date(moves[1].to).getHours()).toBe(9);
    expect(dayKey(new Date(moves[1].to))).toBe("2027-01-12");
  });

  it("leaves published posts and earlier ones alone", () => {
    expect(pushBack(rows, "2026-12-24", 1).map((m) => m.slug)).toEqual(["b"]);
  });
});

describe("spread a series", () => {
  const part = (slug: string, n: number, series = "lf") => row(slug, "draft", { series: { slug: series, name: "Lock-free", part: n, label: null } });

  it("offers only a series with two or more drafts, parts in order", () => {
    const found = seriesToSpread([part("p4", 4), part("p3", 3), part("solo", 1, "one"), row("loose", "draft")]);
    expect(found).toHaveLength(1);
    expect(found[0].parts.map((p) => p.slug)).toEqual(["p3", "p4"]);
  });

  it("puts one part a week on the best-slot weekday and moves off a day that has a post", () => {
    // Today Mon 21 Dec 2026; the best slot is Tuesday (ISO weekday 2) in local time.
    const slot = (() => {
      const local = new Date(2026, 11, 22, 8);
      return { weekday: local.getUTCDay() || 7, hour: local.getUTCHours(), lift_percent: 30 };
    })();
    const moves = spreadSeries([part("p3", 3), part("p4", 4), part("p5", 5)], [slot], "2026-12-21", new Set(["2026-12-29"]));
    expect(moves.map((m) => dayKey(new Date(m.to)))).toEqual(["2026-12-22", "2026-12-30", "2027-01-05"]);
  });
});

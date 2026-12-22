import { describe, expect, it } from "vitest";
import type { PostItem } from "./api";
import { buildTape, nearestMark, publishingCadence, splitTagline } from "./footer";

describe("publishingCadence", () => {
  it("rounds the last quarter to posts a month, in words", () => {
    expect(publishingCadence(6)).toBe("about two a month");
    expect(publishingCadence(4)).toBe("about one a month");
  });

  it("says less than monthly honestly, and nothing for a quiet quarter", () => {
    expect(publishingCadence(1)).toBe("every month or two");
    expect(publishingCadence(0)).toBeNull();
  });
});

describe("splitTagline", () => {
  it("separates the last word, keeping its punctuation", () => {
    expect(splitTagline("I build systems and write about how they break.")).toEqual({
      lead: "I build systems and write about how they ",
      last: "break.",
    });
  });

  it("handles a one-word tagline", () => {
    expect(splitTagline(" Notes ")).toEqual({ lead: "", last: "Notes" });
  });
});

const post = (date: string, reading_min = 20, topic = "systems"): PostItem =>
  ({ slug: date, title: date, summary: null, reading_min, date, series: null, metadata: { topic } }) as unknown as PostItem;

describe("buildTape", () => {
  const now = new Date("2026-12-31T12:00:00Z");
  const labels = [{ key: "systems", label: "Systems" }];

  it("places posts by date on a track that ends today and is never shorter than a quarter", () => {
    const { marks, months } = buildTape([post("2026-12-31"), post("2026-12-01")], labels, now);
    expect(marks.map((m) => m.x)).toEqual([59 / 89, 1]);
    expect(months.map((m) => m.label)).toEqual(["Nov", "Dec"]);
  });

  it("stacks two posts of one day without overlapping, inside the track", () => {
    const { marks } = buildTape([post("2026-12-01", 40), post("2026-12-01", 40)], labels, now);
    expect(marks[1].base).toBe(marks[0].height);
    expect(marks[1].base + marks[1].height).toBeLessThanOrEqual(1);
  });

  it("shares slots between days once a year would not fit side by side", () => {
    const { marks, slots } = buildTape([post("2026-01-01"), post("2026-12-30"), post("2026-12-31")], labels, now);
    expect(slots).toBeLessThanOrEqual(90);
    expect([marks[0].x, marks[1].x, marks[2].x]).toEqual([0, 1, 1]);
    expect(marks[2].base).toBe(marks[1].height);
  });

  it("counts posts by topic, naming a topic that has no record by its key", () => {
    const { topics } = buildTape([post("2026-12-01", 20, "web"), post("2026-12-02"), post("2026-12-03")], labels, now);
    expect(topics).toEqual([
      { key: "systems", label: "Systems", posts: 2 },
      { key: "web", label: "web", posts: 1 },
    ]);
  });
});

describe("nearestMark", () => {
  const marks = [
    { x: 0, base: 0, height: 0.5 },
    { x: 1, base: 0, height: 0.4 },
    { x: 1, base: 0.4, height: 0.4 },
  ];

  it("takes the nearest slot, then the bar at the pointer's height", () => {
    expect(nearestMark(marks, 0.2, 0.9)).toBe(0);
    expect(nearestMark(marks, 0.8, 0.1)).toBe(1);
    expect(nearestMark(marks, 0.8, 0.7)).toBe(2);
  });
});

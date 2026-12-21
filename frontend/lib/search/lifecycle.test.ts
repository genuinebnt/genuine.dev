import { describe, expect, it } from "vitest";
import type { AdminItem } from "../admin/types";
import { lifecycleCommands, parseWhen } from "./lifecycle";

// Monday 2026-12-21, 10:00 local.
const now = new Date(2026, 11, 21, 10, 0);
const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe("parseWhen", () => {
  it("reads a day and a time off the end and returns the title before them", () => {
    const when = parseWhen("rust ownership tomorrow 9:30am", now);
    expect(when?.title).toBe("rust ownership");
    expect(when?.at.getTime()).toBe(at(2026, 12, 22, 9, 30));
  });

  it("takes the next occurrence of a weekday, never today's", () => {
    expect(parseWhen("post on monday", now)?.at.getTime()).toBe(at(2026, 12, 28, 9));
    expect(parseWhen("post friday 14:00", now)?.at.getTime()).toBe(at(2026, 12, 25, 14));
  });

  it("reads 'in N days' and 'in N hours'", () => {
    expect(parseWhen("post in 3 days", now)?.at.getTime()).toBe(at(2026, 12, 24, 9));
    expect(parseWhen("post in 2 hours", now)?.at.getTime()).toBe(at(2026, 12, 21, 12));
  });

  it("is nothing when no time is spoken or the moment has passed", () => {
    expect(parseWhen("rust ownership", now)).toBeNull();
    expect(parseWhen("rust ownership today 8am", now)).toBeNull();
  });

  it("does not take a bare number for a time", () => {
    expect(parseWhen("top 10 tomorrow", now)?.title).toBe("top 10");
  });
});

const item = (slug: string, title: string, status: AdminItem["status"]): AdminItem => ({
  slug,
  title,
  kind: "post",
  status,
  published_at: null,
  scheduled_at: null,
  updated_at: new Date(2026, 11, 20).toISOString(),
  reading_min: 3,
  series: null,
  metadata: {},
});

describe("lifecycleCommands", () => {
  const items = [item("own", "Rust ownership", "draft"), item("live", "Rust lifetimes", "published"), item("sched", "Rust traits", "scheduled")];

  it("offers publishing for drafts and scheduled posts, not live ones", () => {
    const rows = lifecycleCommands({ verb: "publish", text: "rust" }, items, now, () => {});
    expect(rows.map((r) => r.id).sort()).toEqual(["change-publish-own", "change-publish-sched"]);
  });

  it("offers unpublishing only for live posts", () => {
    const rows = lifecycleCommands({ verb: "unpublish", text: "rust" }, items, now, () => {});
    expect(rows.map((r) => r.id)).toEqual(["change-unpublish-live"]);
  });

  it("schedules a draft for the time said, and offers nothing without one", () => {
    const applied: unknown[] = [];
    const [row] = lifecycleCommands({ verb: "schedule", text: "ownership tomorrow 9am" }, items, now, (picked, next, when) => applied.push([picked.slug, next, when]));
    row.run();
    expect(applied).toEqual([["own", "scheduled", new Date(2026, 11, 22, 9).toISOString()]]);
    expect(lifecycleCommands({ verb: "schedule", text: "ownership" }, items, now, () => {})).toEqual([]);
  });
});

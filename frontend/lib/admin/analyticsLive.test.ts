import { describe, expect, it } from "vitest";
import {
  FEED_LIMIT,
  MAX_RECONNECT_MS,
  ageText,
  countView,
  liveState,
  nextReconnectDelay,
  pushEntry,
  rollWindow,
  type LiveEntry,
} from "./analyticsLive";

const entry = (id: number): LiveEntry => ({ id, at: id, kind: "view", text: "t", note: "" });

describe("live analytics helpers", () => {
  it("backs off exponentially but never past the cap", () => {
    expect(nextReconnectDelay(1_000)).toBe(2_000);
    expect(nextReconnectDelay(MAX_RECONNECT_MS)).toBe(MAX_RECONNECT_MS);
  });

  it("calls a connected socket with no readers and no views idle, not live", () => {
    expect(liveState("live", [], [0, 0])).toBe("idle");
    expect(liveState("live", [], [0, 3])).toBe("live");
    expect(liveState("offline", [], [5])).toBe("offline");
  });

  it("keeps the feed newest first and capped", () => {
    const feed = Array.from({ length: FEED_LIMIT + 3 }, (_, i) => i).reduce<LiveEntry[]>((f, i) => pushEntry(f, entry(i)), []);
    expect(feed).toHaveLength(FEED_LIMIT);
    expect(feed[0].id).toBe(FEED_LIMIT + 2);
  });

  it("counts a view into the current minute without mutating the old window", () => {
    const before = [1, 2, 3];
    expect(countView(before)).toEqual([1, 2, 4]);
    expect(before).toEqual([1, 2, 3]);
  });

  it("rolls the window forward by elapsed minutes", () => {
    expect(rollWindow([1, 2, 3, 4], 1)).toEqual([2, 3, 4, 0]);
    expect(rollWindow([1, 2], 9)).toEqual([0, 0]);
  });

  it("words an event's age", () => {
    expect(ageText(3_000)).toBe("now");
    expect(ageText(42_000)).toBe("42s");
    expect(ageText(185_000)).toBe("3m");
  });
});

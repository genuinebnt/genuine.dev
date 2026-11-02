import { describe, expect, it } from "vitest";
import { IDLE_GAP_MS, observe, personalMinutes, sampleOf, startTracker, withSample, type PaceSample } from "./readingPace";

/** Reads from `from` to `to` percent in `stepMs` per percent. */
function readThrough(from: number, to: number, stepMs: number, start = 0) {
  let tracker = startTracker(from, start);
  for (let p = from + 1; p <= to; p++) tracker = observe(tracker, p, start + (p - from) * stepMs);
  return tracker;
}

describe("reading pace", () => {
  it("measures a steady read against the stock estimate", () => {
    // 100 percent at 4.2s each is 7 minutes: exactly the stock estimate.
    const sample = sampleOf(readThrough(0, 100, 4_200), "a", 7, 0);
    expect(sample?.ratio).toBeCloseTo(1, 2);
  });

  it("drops the time of a long idle gap", () => {
    let tracker = readThrough(0, 50, 4_200);
    tracker = observe(tracker, 51, tracker.lastAt + 10 * 60_000);
    tracker = observe(tracker, 100, tracker.lastAt + 49 * 4_200);
    const sample = sampleOf(tracker, "a", 7, 0);
    expect(tracker.activeMs).toBeLessThan(IDLE_GAP_MS * 6);
    expect(sample?.ratio).toBeCloseTo(1, 1);
  });

  it("ignores jumps and scrolling back up", () => {
    let tracker = startTracker(0, 0);
    tracker = observe(tracker, 40, 4_000);
    tracker = observe(tracker, 10, 8_000);
    expect(tracker.coveredPercent).toBe(0);
    expect(tracker.activeMs).toBe(0);
  });

  it("learns nothing from a glance or from a skim", () => {
    expect(sampleOf(readThrough(0, 10, 4_200), "a", 7, 0)).toBeNull();
    expect(sampleOf(readThrough(0, 100, 200), "a", 7, 0)).toBeNull();
  });

  it("shows the stock estimate until there are three reads, then the median", () => {
    const sample = (slug: string, ratio: number): PaceSample => ({ slug, ratio, at: 0 });
    expect(personalMinutes([sample("a", 0.7), sample("b", 0.7)], 10)).toBeNull();
    expect(personalMinutes([sample("a", 0.5), sample("b", 0.7), sample("c", 2)], 10)).toBe(7);
  });

  it("keeps one sample per post", () => {
    const first: PaceSample = { slug: "a", ratio: 1, at: 1 };
    const again: PaceSample = { slug: "a", ratio: 0.5, at: 2 };
    expect(withSample([first], again)).toEqual([again]);
  });
});

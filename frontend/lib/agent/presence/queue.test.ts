import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DWELL_MS, LEAD_MS, PresenceQueue, type Step } from "./queue";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function step(log: string[], name: string, kind: Step["kind"] = "block"): Step {
  return {
    kind,
    show: (grouped) => (log.push(`ring ${name}${grouped ? " (group)" : ""}`), () => log.push(`off ${name}`)),
    run: () => log.push(`run ${name}`),
    dropped: () => log.push(`dropped ${name}`),
  };
}

describe("PresenceQueue", () => {
  it("rings a target before its action and keeps it ringed for the dwell", async () => {
    const log: string[] = [];
    new PresenceQueue().add(step(log, "a"));
    await vi.advanceTimersByTimeAsync(LEAD_MS - 1);
    expect(log).toEqual(["ring a"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(log).toEqual(["ring a", "run a"]);
    await vi.advanceTimersByTimeAsync(DWELL_MS.block);
    expect(log).toEqual(["ring a", "run a", "off a"]);
  });

  it("runs a long queue as one group, so watching never makes the work slower", async () => {
    const log: string[] = [];
    const sizes: number[] = [];
    const queue = new PresenceQueue(undefined, (size) => sizes.push(size));
    for (let n = 0; n < 12; n += 1) queue.add(step(log, String(n), "panel"));
    await vi.advanceTimersByTimeAsync(LEAD_MS + DWELL_MS.panel);
    expect(log.filter((line) => line.startsWith("run"))).toHaveLength(12);
    expect(log[0]).toBe("ring 0 (group)");
    expect(sizes).toEqual([12, 0]);
  });

  it("stays busy until the last action has had its dwell, so Done is not said over it", async () => {
    const busy: boolean[] = [];
    const queue = new PresenceQueue(undefined, undefined, (now) => busy.push(now));
    queue.add(step([], "a"));
    queue.add(step([], "b"));
    await vi.advanceTimersByTimeAsync(2 * (LEAD_MS + DWELL_MS.block) - 1);
    expect(busy).toEqual([true]);
    await vi.advanceTimersByTimeAsync(1);
    expect(busy).toEqual([true, false]);
  });

  it("does not pause or dwell when the owner asked for Fast", async () => {
    const log: string[] = [];
    new PresenceQueue(() => true).add(step(log, "a"));
    await vi.advanceTimersByTimeAsync(0);
    expect(log).toEqual(["ring a", "run a", "off a"]);
  });

  it("holds the next action while paused and drops it on Stop", async () => {
    const log: string[] = [];
    const queue = new PresenceQueue();
    queue.pause();
    queue.add(step(log, "a"));
    await vi.advanceTimersByTimeAsync(5000);
    expect(log).toEqual([]);
    expect(queue.waiting).toBe(1);
    queue.clear();
    await vi.advanceTimersByTimeAsync(5000);
    expect(log).toEqual(["dropped a"]);
  });
});

import { describe, expect, it } from "vitest";
import { headline, noJobs, pollDelayMs, progressText, share, workOn, type RunningJob } from "./jobs";

const job = (over: Partial<RunningJob> = {}): RunningJob => ({ run: "r", thread: null, title: "Check all links", note: null, done: null, total: null, steps: 0, paused: false, out_of_budget: false, target: null, ...over });

describe("headline", () => {
  it("names only what there is, and agrees with the count", () => {
    expect(headline(noJobs)).toBe("");
    expect(headline({ ...noJobs, running: [job()] })).toBe("1 running");
    const waiting = { run: "r", call: "c", tool: "t", args: {}, asked_at: "", thread: null };
    expect(headline({ running: [job()], needs_you: [waiting, waiting], recent: [] })).toBe("1 running · 2 need you");
    expect(headline({ ...noJobs, needs_you: [waiting] })).toBe("1 needs you");
  });
});

describe("share and progressText", () => {
  it("shows a share only once the tool says how many parts there are", () => {
    expect(share(job({ done: 142, total: 310 }))).toBeCloseTo(0.458, 2);
    expect(share(job({ done: 3 }))).toBeNull();
    expect(share(job({ done: 0, total: 0 }))).toBeNull();
    expect(share(job({ done: 9, total: 4 }))).toBe(1);
  });

  it("falls back to the steps taken so far", () => {
    expect(progressText(job({ done: 142, total: 310 }))).toBe("142 of 310");
    expect(progressText(job({ steps: 1 }))).toBe("1 step");
    expect(progressText(job())).toBe("starting");
    expect(progressText(job({ done: 142, total: 310, paused: true }))).toBe("142 of 310 · paused");
    expect(progressText(job({ steps: 2, out_of_budget: true }))).toBe("2 steps · waiting for budget");
  });
});

describe("pollDelayMs", () => {
  it("asks quickly while something runs or the tray is open", () => {
    expect(pollDelayMs(noJobs, false)).toBe(30_000);
    expect(pollDelayMs(noJobs, true)).toBe(3_000);
    expect(pollDelayMs({ ...noJobs, running: [job()] }, false)).toBe(3_000);
  });
});

describe("workOn", () => {
  it("finds the job working on an item and no other", () => {
    const here = job({ run: "a", target: { kind: "document", id: "wal" } });
    const there = job({ run: "b", target: { kind: "series", id: "wal" } });
    expect(workOn([there, here, job({ run: "c" })], { kind: "document", id: "wal" })?.run).toBe("a");
    expect(workOn([there], { kind: "document", id: "wal" })).toBeNull();
    expect(workOn([], { kind: "idea", id: "i1" })).toBeNull();
  });
});

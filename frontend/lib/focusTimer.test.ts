import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, advanceTimer, freshTimer, mmss, parseConfig } from "./focusTimer";

const running = (secs: number, extra = {}) => ({ ...freshTimer(DEFAULT_CONFIG), running: true, secs, ...extra });

describe("advanceTimer", () => {
  it("leaves a stopped timer alone", () => {
    const stopped = freshTimer(DEFAULT_CONFIG);
    expect(advanceTimer(stopped, 30, DEFAULT_CONFIG, "pom")).toBe(stopped);
  });

  it("moves from focus to a short break, counting the session", () => {
    const next = advanceTimer(running(1), 2, DEFAULT_CONFIG, "pom");
    expect(next).toMatchObject({ phase: "break", done: 1, secs: 5 * 60 });
  });

  it("takes a long break after the fourth focus session, and starts the cycle over after it", () => {
    const long = advanceTimer(running(1, { done: 3, cycle: 4 }), 2, DEFAULT_CONFIG, "pom");
    expect(long).toMatchObject({ phase: "long", done: 4, secs: 15 * 60 });
    const back = advanceTimer({ ...long, secs: 1 }, 2, DEFAULT_CONFIG, "pom");
    expect(back).toMatchObject({ phase: "focus", cycle: 1, done: 0 });
  });

  it("stops a countdown at zero instead of rolling on", () => {
    expect(advanceTimer(running(1), 2, DEFAULT_CONFIG, "timer")).toMatchObject({ running: false, secs: 0 });
  });

  it("counts a stopwatch up", () => {
    expect(advanceTimer(running(10), 2.5, DEFAULT_CONFIG, "sw").secs).toBe(12.5);
  });
});

describe("parseConfig", () => {
  it("falls back to defaults for anything unreadable", () => {
    expect(parseConfig("nonsense")).toEqual(DEFAULT_CONFIG);
    expect(parseConfig({ mode: "other", focus: "x", chime: 1 })).toEqual(DEFAULT_CONFIG);
  });

  it("keeps lengths inside their limits", () => {
    expect(parseConfig({ focus: 500, breakLength: 0, countdown: 12 })).toMatchObject({ focus: 60, breakLength: 3, countdown: 12 });
  });
});

describe("mmss", () => {
  it("pads minutes and seconds", () => {
    expect(mmss(65)).toBe("01:05");
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { foundOn, markFound } from "./found";

describe("what is hidden in a scene", () => {
  let kept: Map<string, string>;
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal("localStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) });
  });
  afterEach(() => void vi.unstubAllGlobals());

  it("answers on the day it is pressed, has changed by the next, and can be found again after three weeks", () => {
    expect(markFound("space", 100)).toBe(true);
    expect([100, 101, 121, 122].map((day) => foundOn("space", day))).toEqual([1, 2, 2, 0]);
  });

  it("keeps the first day when it is pressed again", () => {
    markFound("space", 100);
    expect(markFound("space", 105)).toBe(false);
    expect(foundOn("space", 121)).toBe(2);
  });

  it("is each theme's own", () => {
    markFound("space", 100);
    expect(foundOn("neon", 100)).toBe(0);
  });

  it("is simply not found where the browser keeps nothing, or something else", () => {
    kept.set("festivalFound", "nonsense");
    expect(foundOn("space", 100)).toBe(0);
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("full"); } });
    expect(markFound("space", 100)).toBe(false);
  });
});

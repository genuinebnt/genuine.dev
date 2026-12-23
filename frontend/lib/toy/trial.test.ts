import { describe, expect, it } from "vitest";
import { MOST_BYTES, verdict } from "./trial";

const passed = { toy: "tried", wide: null, moves: false, reach: null } as const;

describe("the verdict on a toy", () => {
  it("passes one that opened, stayed inside the phone, could be used by keyboard and asked for nothing", () => {
    const { looks, problem } = verdict("x".repeat(6 * 1024), { open: true, errors: [], asked: [], tried: passed });
    expect(problem).toBeNull();
    expect(looks.at(-1)?.said).toBe("6 KB of the 60 KB allowed");
  });

  it("names the first thing that is wrong, so the one who wrote it can mend it", () => {
    const wide = { ...passed, wide: { by: 40, what: '<ol> "job 1"' } };
    expect(verdict("x", { open: true, errors: [], asked: [], tried: wide }).problem).toBe('Fits a 320 px phone: no. It is 40 px too wide at <ol> "job 1".');
    expect(verdict("x", { open: true, errors: ["go is not defined"], asked: [], tried: passed }).problem).toBe("Opens without an error: no. It failed: go is not defined");
  });

  it("does not pass one that hangs, on anything that was never looked at", () => {
    const { looks } = verdict("x", { open: false, errors: [], asked: [] });
    expect(looks.filter((look) => look.why).map((look) => look.said)).toEqual(["Opens without an error", "Fits a 320 px phone", "Works with the keyboard", "Still when animation is off"]);
  });

  it("does not pass one that is too large or reached for the network", () => {
    expect(verdict("x".repeat(MOST_BYTES + 1), { open: true, errors: [], asked: [], tried: passed }).problem).toContain("too large");
    expect(verdict("x", { open: true, errors: [], asked: ["https://a.example/"], tried: passed }).problem).toContain("https://a.example/");
  });
});

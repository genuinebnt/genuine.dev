import { describe, expect, it } from "vitest";
import { cssDurationMs, stepAtFraction, stepChangesFile, stepTitle, thumbFraction } from "./scrub";

describe("the step scrubber", () => {
  it("maps a place on the track to the segment under it, clamped at both ends", () => {
    expect(stepAtFraction(0, 5)).toBe(0);
    expect(stepAtFraction(0.41, 5)).toBe(2);
    expect(stepAtFraction(1, 5)).toBe(4);
    expect(stepAtFraction(-0.3, 5)).toBe(0);
    expect(stepAtFraction(0.5, 0)).toBe(0);
  });

  it("puts the thumb in the middle of its segment, which maps back to the same step", () => {
    for (let step = 0; step < 5; step++) expect(stepAtFraction(thumbFraction(step, 5), 5)).toBe(step);
  });
});

describe("a step's short title", () => {
  it("takes the first sentence and shortens a long one", () => {
    expect(stepTitle("A ring is a Vec of slots. Nothing else.")).toBe("A ring is a Vec of slots");
    expect(stepTitle("Pop is the mirror image: take the item at head")).toBe("Pop is the mirror image");
    expect(stepTitle("x".repeat(80))).toHaveLength(44);
    expect(stepTitle("x".repeat(80)).endsWith("…")).toBe(true);
  });
});

describe("changes since the last step", () => {
  const steps = [{ file: "a.rs" }, { file: "a.rs" }, { file: "b.rs" }];
  it("exists only when the step before it points at the same file", () => {
    expect(stepChangesFile(steps, 0)).toBe(false);
    expect(stepChangesFile(steps, 1)).toBe(true);
    expect(stepChangesFile(steps, 2)).toBe(false);
    expect(stepChangesFile(steps, null)).toBe(false);
  });
});

describe("reading a CSS duration", () => {
  it("reads ms and s, and treats anything else as no animation", () => {
    expect(cssDurationMs("280ms")).toBe(280);
    expect(cssDurationMs(" 0.28s ")).toBe(280);
    expect(cssDurationMs("calc(280ms * 1)")).toBe(0);
    expect(cssDurationMs("0ms")).toBe(0);
  });
});

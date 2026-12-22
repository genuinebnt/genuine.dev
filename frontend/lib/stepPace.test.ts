import { describe, expect, it } from "vitest";
import { stepHoldMs } from "./stepPace";

describe("stepHoldMs", () => {
  it("gives a longer text more time, and neither rushes a short one nor stalls on a long one", () => {
    const words = (count: number) => Array.from({ length: count }, () => "word").join(" ");
    expect(stepHoldMs("")).toBe(3000);
    expect(stepHoldMs(words(17))).toBe(6300);
    expect(stepHoldMs(words(80))).toBe(10_000);
  });
});

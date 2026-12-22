import { describe, expect, it } from "vitest";
import { startsBelowFold } from "./reveal";

describe("which blocks wait for the scroll", () => {
  it("holds back only a block that is wholly below the window", () => {
    expect(startsBelowFold({ top: 900, height: 200 }, 800)).toBe(true);
    expect(startsBelowFold({ top: 790, height: 200 }, 800)).toBe(false);
    expect(startsBelowFold({ top: -400, height: 200 }, 800)).toBe(false);
  });

  it("leaves a block with no box alone, since it could never be seen arriving", () => {
    expect(startsBelowFold({ top: 900, height: 0 }, 800)).toBe(false);
  });
});

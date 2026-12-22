import { describe, expect, it } from "vitest";
import { between } from "./tweenDrawing";

describe("between", () => {
  it("moves every number in a path and lands exactly on the new one", () => {
    const curve = between("M0 10 C5 10 5 20 10 20", "M100 10 C105 10 105 40 110 40");
    expect(curve?.(0.5)).toBe("M50 10 C55 10 55 30 60 30");
    expect(curve?.(1)).toBe("M100 10 C105 10 105 40 110 40");
  });
  it("keeps the unit of a length", () => {
    expect(between("701px", "631px")?.(0.5)).toBe("666px");
  });
  it("does not move between shapes of a different kind", () => {
    expect(between("M0 0 L1 1", "M0 0 C1 1 2 2 3 3")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { shouldClose } from "./sheetDrag";

describe("shouldClose", () => {
  it("closes on a long pull and on a quick flick, not on a short slow one or an upward drag", () => {
    expect(shouldClose(140, 900)).toBe(true);
    expect(shouldClose(40, 50)).toBe(true);
    expect(shouldClose(40, 600)).toBe(false);
    expect(shouldClose(-80, 50)).toBe(false);
  });

  it("ignores a tap that barely moved", () => {
    expect(shouldClose(6, 1)).toBe(false);
  });
});

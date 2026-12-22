import { describe, expect, it } from "vitest";
import { shouldClose } from "./sheetPull";

describe("shouldClose", () => {
  it("closes on a long pull and on a quick flick, not on a short slow one or an upward drag", () => {
    expect(shouldClose(140, 0)).toBe(true);
    expect(shouldClose(40, 0.8)).toBe(true);
    expect(shouldClose(40, 0.1)).toBe(false);
    expect(shouldClose(-80, 0)).toBe(false);
  });

  it("ignores a tap that barely moved, however fast", () => {
    expect(shouldClose(6, 6)).toBe(false);
  });

  it("stays open when the finger is flicked back up after a long pull", () => {
    expect(shouldClose(160, -1.2)).toBe(false);
  });
});

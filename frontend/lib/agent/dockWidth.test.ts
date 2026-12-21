import { describe, expect, it } from "vitest";
import { clampDockWidth, DOCK_DEFAULT_PX, DOCK_MAX_PX, DOCK_MIN_PX } from "./dockWidth";

describe("clampDockWidth", () => {
  it("keeps a width the column can hold", () => {
    expect(clampDockWidth(400)).toBe(400);
  });

  it("stops a drag at the narrowest and widest the column allows", () => {
    expect(clampDockWidth(50)).toBe(DOCK_MIN_PX);
    expect(clampDockWidth(2000)).toBe(DOCK_MAX_PX);
  });

  it("starts over at the default when storage held something else", () => {
    expect(clampDockWidth(Number("wide"))).toBe(DOCK_DEFAULT_PX);
  });
});

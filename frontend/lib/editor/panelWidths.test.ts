import { describe, expect, it } from "vitest";
import { clampWidth, DEFAULT_WIDTHS, parseWidths, resized, snapRightWidth, stepRightWidth, widthFor } from "./panelWidths";

describe("panel widths", () => {
  it("keeps a dragged left width inside the limits", () => {
    expect(clampWidth("left", 40)).toBe(220);
    expect(clampWidth("left", 2000)).toBe(440);
  });

  it("snaps a dragged right width to 260, 320 or 420", () => {
    expect(snapRightWidth(270)).toBe(260);
    expect(snapRightWidth(300)).toBe(320);
    expect(snapRightWidth(2000)).toBe(420);
    expect(snapRightWidth(10)).toBe(260);
  });

  it("steps from one snap to the next and stops at the ends", () => {
    expect(stepRightWidth(320, 1)).toBe(420);
    expect(stepRightWidth(420, 1)).toBe(420);
    expect(stepRightWidth(320, -1)).toBe(260);
    expect(stepRightWidth(260, -1)).toBe(260);
  });

  it("remembers the right width per tab and restores a tab's own default", () => {
    const wider = resized(DEFAULT_WIDTHS, "right", "block", 400);
    expect(widthFor(wider, "right", "block")).toBe(420);
    expect(widthFor(wider, "right", "ai")).toBe(DEFAULT_WIDTHS.right.ai);
    expect(widthFor(resized(wider, "right", "block", null), "right", "block")).toBe(260);
  });

  it("falls back per field when the stored value is damaged, and ignores the old single right width", () => {
    expect(parseWidths('{"left":300,"right":{"ai":"wide","block":300}}')).toEqual({ left: 300, right: { ...DEFAULT_WIDTHS.right, block: 320 } });
    expect(parseWidths('{"left":300,"right":330}')).toEqual({ left: 300, right: DEFAULT_WIDTHS.right });
    expect(parseWidths("not json")).toEqual(DEFAULT_WIDTHS);
  });
});

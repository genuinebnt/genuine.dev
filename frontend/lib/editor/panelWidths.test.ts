import { describe, expect, it } from "vitest";
import { canvasRoom, clampWidth, DEFAULT_WIDTHS, MIN_CANVAS_PX, parseWidths, resized, rightThatFitsBesideLeft, snapRightWidth, stepRightWidth, widestRight, widthFor } from "./panelWidths";

describe("panel widths", () => {
  it("keeps a dragged left width inside the limits", () => {
    expect(clampWidth("left", 40)).toBe(220);
    expect(clampWidth("left", 2000)).toBe(440);
  });

  it("snaps a dragged right width to the nearest of its five widths", () => {
    expect(snapRightWidth(270)).toBe(260);
    expect(snapRightWidth(300)).toBe(320);
    expect(snapRightWidth(500)).toBe(560);
    expect(snapRightWidth(2000)).toBe(720);
    expect(snapRightWidth(10)).toBe(260);
  });

  it("never snaps wider than the window allows, but never narrower than the narrowest", () => {
    expect(snapRightWidth(2000, 600)).toBe(560);
    expect(snapRightWidth(2000, 100)).toBe(260);
  });

  it("steps from one snap to the next and stops at the ends and at the window's limit", () => {
    expect(stepRightWidth(320, 1)).toBe(420);
    expect(stepRightWidth(720, 1)).toBe(720);
    expect(stepRightWidth(320, -1)).toBe(260);
    expect(stepRightWidth(260, -1)).toBe(260);
    expect(stepRightWidth(420, 1, 450)).toBe(420);
  });

  it("works out the room the page keeps, and the widest right panel that leaves it", () => {
    expect(canvasRoom(1440, 272, 420)).toBe(704);
    expect(widestRight(1440)).toBe(1440 - 44 - MIN_CANVAS_PX);
    expect(rightThatFitsBesideLeft(1440, 272)).toBe(560);
    expect(rightThatFitsBesideLeft(1280, 272)).toBe(420);
    expect(rightThatFitsBesideLeft(900, 272)).toBe(260);
  });

  it("remembers the right width per tab and restores a tab's own default", () => {
    const wider = resized(DEFAULT_WIDTHS, "right", "block", 400);
    expect(widthFor(wider, "right", "block")).toBe(420);
    expect(widthFor(resized(DEFAULT_WIDTHS, "right", "ai", 700, 560), "right", "ai")).toBe(560);
    expect(widthFor(wider, "right", "ai")).toBe(DEFAULT_WIDTHS.right.ai);
    expect(widthFor(resized(wider, "right", "block", null), "right", "block")).toBe(260);
  });

  it("falls back per field when the stored value is damaged, and ignores the old single right width", () => {
    expect(parseWidths('{"left":300,"right":{"ai":"wide","block":300}}')).toEqual({ left: 300, right: { ...DEFAULT_WIDTHS.right, block: 320 } });
    expect(parseWidths('{"left":300,"right":330}')).toEqual({ left: 300, right: DEFAULT_WIDTHS.right });
    expect(parseWidths("not json")).toEqual(DEFAULT_WIDTHS);
  });
});

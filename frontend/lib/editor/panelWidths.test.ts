import { describe, expect, it } from "vitest";
import { canvasRoom, clampWidth, DEFAULT_WIDTHS, isExpanded, MIN_CANVAS_PX, parseWidths, resized, rightThatFitsBesideLeft, snapRightWidth, stepRightWidth, widestRight } from "./panelWidths";

describe("panel widths", () => {
  it("keeps a dragged left width inside the limits", () => {
    expect(clampWidth("left", 40)).toBe(220);
    expect(clampWidth("left", 2000)).toBe(440);
  });

  it("snaps a dragged right width to the nearest of its four widths", () => {
    expect(snapRightWidth(270)).toBe(320);
    expect(snapRightWidth(300)).toBe(320);
    expect(snapRightWidth(500)).toBe(560);
    expect(snapRightWidth(2000)).toBe(720);
    expect(snapRightWidth(10)).toBe(320);
  });

  it("never snaps wider than the window allows, but never narrower than the narrowest", () => {
    expect(snapRightWidth(2000, 600)).toBe(560);
    expect(snapRightWidth(2000, 100)).toBe(320);
  });

  it("steps from one snap to the next and stops at the ends and at the window's limit", () => {
    expect(stepRightWidth(320, 1)).toBe(420);
    expect(stepRightWidth(720, 1)).toBe(720);
    expect(stepRightWidth(420, -1)).toBe(320);
    expect(stepRightWidth(320, -1)).toBe(320);
    expect(stepRightWidth(420, 1, 450)).toBe(420);
  });

  it("works out the room the page keeps, and the widest right panel that leaves it", () => {
    expect(canvasRoom(1440, 272, 420)).toBe(704);
    expect(widestRight(1440)).toBe(1440 - 44 - MIN_CANVAS_PX);
    expect(rightThatFitsBesideLeft(1440, 272)).toBe(560);
    expect(rightThatFitsBesideLeft(1280, 272)).toBe(420);
    expect(rightThatFitsBesideLeft(900, 272)).toBe(320);
  });

  it("keeps one right width for every tab, and restores the default", () => {
    const wider = resized(DEFAULT_WIDTHS, "right", 400);
    expect(wider.right).toBe(420);
    expect(resized(DEFAULT_WIDTHS, "right", 700, 560).right).toBe(560);
    expect(resized(wider, "right", null).right).toBe(320);
    expect(resized(wider, "left", 300)).toEqual({ left: 300, right: 420 });
  });

  it("calls the panel expanded once it is as wide as the window allows", () => {
    expect(isExpanded(720, 900)).toBe(true);
    expect(isExpanded(560, 900)).toBe(false);
    expect(isExpanded(560, 600)).toBe(true);
    expect(isExpanded(320, 340)).toBe(false);
  });

  it("keeps an expanded width over a reload", () => {
    expect(parseWidths(JSON.stringify(resized(DEFAULT_WIDTHS, "right", 720)))).toEqual({ left: 272, right: 720 });
  });

  it("falls back per field when the stored value is damaged, and ignores the old per-tab widths", () => {
    expect(parseWidths('{"left":300,"right":"wide"}')).toEqual({ left: 300, right: DEFAULT_WIDTHS.right });
    expect(parseWidths('{"left":300,"right":{"ai":420,"block":260}}')).toEqual({ left: 300, right: DEFAULT_WIDTHS.right });
    expect(parseWidths('{"left":300,"right":260}')).toEqual({ left: 300, right: 320 });
    expect(parseWidths("null")).toEqual(DEFAULT_WIDTHS);
    expect(parseWidths("not json")).toEqual(DEFAULT_WIDTHS);
  });
});

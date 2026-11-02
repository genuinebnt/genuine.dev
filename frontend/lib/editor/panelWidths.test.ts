import { describe, expect, it } from "vitest";
import { clampWidth, DEFAULT_WIDTHS, parseWidths } from "./panelWidths";

describe("panel widths", () => {
  it("keeps a dragged width inside the limits", () => {
    expect(clampWidth("left", 40)).toBe(220);
    expect(clampWidth("right", 2000)).toBe(560);
  });

  it("falls back per side when the stored value is damaged", () => {
    expect(parseWidths('{"left":300,"right":"wide"}')).toEqual({ left: 300, right: DEFAULT_WIDTHS.right });
    expect(parseWidths("not json")).toEqual(DEFAULT_WIDTHS);
  });
});

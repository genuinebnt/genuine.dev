import { describe, expect, it } from "vitest";
import { placeCard } from "./placement";

describe("placeCard", () => {
  const viewport = { width: 1000, height: 800 };
  const card = { width: 320, height: 160 };

  it("sits under the link when there is room", () => {
    expect(placeCard({ top: 100, bottom: 120, left: 200, width: 80 }, card, viewport)).toEqual({ top: 128, left: 200 });
  });

  it("flips above a link near the bottom of the window", () => {
    expect(placeCard({ top: 700, bottom: 720, left: 200, width: 80 }, card, viewport).top).toBe(532);
  });

  it("prefers above when asked, centred on the anchor, and drops below at the top of the window", () => {
    const selection = { top: 300, bottom: 320, left: 400, width: 200 };
    expect(placeCard(selection, card, viewport, { prefer: "above", centre: true })).toEqual({ top: 132, left: 340 });
    expect(placeCard({ ...selection, top: 60, bottom: 80 }, card, viewport, { prefer: "above" }).top).toBe(88);
  });

  it("stays inside the window's right edge", () => {
    expect(placeCard({ top: 100, bottom: 120, left: 900, width: 80 }, card, viewport).left).toBe(672);
  });
});

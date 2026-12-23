import { describe, expect, it } from "vitest";
import { placeCard, placeLinkCard } from "./placement";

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

describe("placeLinkCard", () => {
  const viewport = { width: 1000, height: 800 };
  const card = { width: 320, height: 160 };
  const wrapped = (top: number) => [
    { top, bottom: top + 20, left: 600, width: 90 },
    { top: top + 32, bottom: top + 52, left: 100, width: 60 },
  ];

  it("hangs from the last line of a link that runs over", () => {
    expect(placeLinkCard(wrapped(100), card, viewport)).toEqual({ top: 155, left: 100, up: false, fromStart: 0, fromEnd: 260 });
  });

  it("stands on the first line when there is no room below", () => {
    expect(placeLinkCard(wrapped(700), card, viewport)).toEqual({ top: 537, left: 600, up: true, fromStart: 0, fromEnd: 230 });
  });

  it("reads a browser's rectangle, whose fields are not its own", () => {
    class Rect {
      get top() { return 100; }
      get bottom() { return 120; }
      get left() { return 200; }
      get width() { return 80; }
    }
    expect(placeLinkCard([new Rect()], card, viewport)).toMatchObject({ top: 123, left: 200 });
  });

  it("says where the link meets a card that was moved in from the window's edge", () => {
    expect(placeLinkCard([{ top: 100, bottom: 120, left: 900, width: 60 }], card, viewport)).toMatchObject({ left: 672, fromStart: 228, fromEnd: 32 });
  });
});

import { describe, expect, it } from "vitest";
import { clampSize, readStoredSize, resizeBy } from "./paletteSize";

const window1440 = { w: 1440, h: 900 };

describe("clampSize", () => {
  it("keeps the palette readable and inside the window", () => {
    expect(clampSize({ w: 100, h: 100 }, window1440)).toEqual({ w: 480, h: 320 });
    expect(clampSize({ w: 5000, h: 5000 }, window1440)).toEqual({ w: 1296, h: 760 });
  });

  it("snaps to the 8px grid", () => {
    expect(clampSize({ w: 803, h: 517 }, window1440)).toEqual({ w: 800, h: 520 });
  });

  it("never asks for more than a small window has", () => {
    expect(clampSize({ w: 900, h: 700 }, { w: 500, h: 400 })).toEqual({ w: 480, h: 320 });
  });
});

describe("resizeBy", () => {
  const start = { w: 800, h: 480 };

  it("widens on both sides so the palette stays centred", () => {
    expect(resizeBy(start, "e", 40, 0, window1440)).toEqual({ w: 880, h: 480 });
    expect(resizeBy(start, "w", -40, 0, window1440)).toEqual({ w: 880, h: 480 });
  });

  it("grows downward only, from the bottom edge or a bottom corner", () => {
    expect(resizeBy(start, "s", 50, 64, window1440)).toEqual({ w: 800, h: 544 });
    expect(resizeBy(start, "se", 40, 64, window1440)).toEqual({ w: 880, h: 544 });
  });
});

describe("readStoredSize", () => {
  const store = (value: string | null) => ({ getItem: () => value });

  it("returns a saved size", () => {
    expect(readStoredSize(store('{"w":900,"h":500}'))).toEqual({ w: 900, h: 500 });
  });

  it("ignores anything that isn't a size", () => {
    expect(readStoredSize(store("nonsense"))).toBeNull();
    expect(readStoredSize(store('{"w":"wide"}'))).toBeNull();
    expect(readStoredSize(null)).toBeNull();
  });
});

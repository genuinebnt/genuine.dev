import { describe, expect, it } from "vitest";
import { elementScrollProgress, windowScrollProgress } from "./scrollProgress";

describe("windowScrollProgress", () => {
  it("reads 0 while the article has no height yet, not 100", () => {
    expect(windowScrollProgress({ top: 120, bottom: 120 }, 0, 800)).toBe(0);
  });

  it("is the share scrolled of the distance the article extends past the viewport", () => {
    expect(windowScrollProgress({ top: -600, bottom: 1400 }, 2000, 800)).toBe(50);
  });

  it("reads 100 for an article that fits on screen once it has been laid out", () => {
    expect(windowScrollProgress({ top: 80, bottom: 500 }, 420, 800)).toBe(100);
  });
});

describe("elementScrollProgress", () => {
  it("reads 0 while the panel has no content yet", () => {
    expect(elementScrollProgress(0, 0, 600)).toBe(0);
  });

  it("is the scroll position over the scrollable distance", () => {
    expect(elementScrollProgress(300, 1600, 600)).toBe(30);
  });
});

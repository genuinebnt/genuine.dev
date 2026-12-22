import { describe, expect, it } from "vitest";
import { articleProgress } from "./scrollProgress";

describe("articleProgress", () => {
  it("reads 0 while the article has no height yet, not 100", () => {
    expect(articleProgress({ top: 120, bottom: 120 }, 0, 800)).toBe(0);
  });

  it("is the share scrolled of the distance the article extends past the viewport", () => {
    expect(articleProgress({ top: -600, bottom: 1400 }, 2000, 800)).toBe(50);
  });

  it("reads 100 for an article that fits on screen once it has been laid out", () => {
    expect(articleProgress({ top: 80, bottom: 500 }, 420, 800)).toBe(100);
  });
});

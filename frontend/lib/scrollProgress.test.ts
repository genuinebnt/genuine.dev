import { describe, expect, it } from "vitest";
import { articleProgress, scrolledShare } from "./scrollProgress";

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

describe("scrolledShare", () => {
  it("is the share of the distance the box can scroll", () => {
    expect(scrolledShare({ scrollTop: 300, scrollHeight: 1600, clientHeight: 1000 })).toBe(50);
  });

  it("reads 0 when everything fits, so a short page has no strip", () => {
    expect(scrolledShare({ scrollTop: 0, scrollHeight: 900, clientHeight: 900 })).toBe(0);
  });

  it("stays within 0 and 100 while a phone overscrolls", () => {
    expect(scrolledShare({ scrollTop: -40, scrollHeight: 1600, clientHeight: 1000 })).toBe(0);
    expect(scrolledShare({ scrollTop: 640, scrollHeight: 1600, clientHeight: 1000 })).toBe(100);
  });
});

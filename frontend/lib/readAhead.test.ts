import { describe, expect, it } from "vitest";
import { mayReadAhead, scrolledFraction } from "./readAhead";

describe("mayReadAhead", () => {
  it("is allowed when the browser reports no connection hints", () => {
    expect(mayReadAhead(undefined)).toBe(true);
  });
  it("is refused when the reader asked to save data", () => {
    expect(mayReadAhead({ saveData: true, effectiveType: "4g" })).toBe(false);
  });
  it("is refused on a slow connection", () => {
    expect(mayReadAhead({ effectiveType: "3g" })).toBe(false);
  });
  it("is allowed on 4g", () => {
    expect(mayReadAhead({ effectiveType: "4g" })).toBe(true);
  });
});

describe("scrolledFraction", () => {
  it("counts the viewport's bottom edge as read", () => {
    expect(scrolledFraction(600, 400, 2000)).toBe(0.5);
  });
  it("caps at the whole page", () => {
    expect(scrolledFraction(5000, 800, 2000)).toBe(1);
  });
  it("is zero for an empty page", () => {
    expect(scrolledFraction(0, 800, 0)).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { publishingCadence, splitTagline } from "./footer";

describe("publishingCadence", () => {
  it("rounds the last quarter to posts a month, in words", () => {
    expect(publishingCadence(6)).toBe("about two a month");
    expect(publishingCadence(4)).toBe("about one a month");
  });

  it("says less than monthly honestly, and nothing for a quiet quarter", () => {
    expect(publishingCadence(1)).toBe("every month or two");
    expect(publishingCadence(0)).toBeNull();
  });
});

describe("splitTagline", () => {
  it("separates the last word, keeping its punctuation", () => {
    expect(splitTagline("I build systems and write about how they break.")).toEqual({
      lead: "I build systems and write about how they ",
      last: "break.",
    });
  });

  it("handles a one-word tagline", () => {
    expect(splitTagline(" Notes ")).toEqual({ lead: "", last: "Notes" });
  });
});

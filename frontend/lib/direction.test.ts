import { describe, expect, it } from "vitest";
import { textDirection } from "./direction";

describe("textDirection", () => {
  it("reads right to left for Arabic and Hebrew, including regional tags", () => {
    expect(textDirection("ar")).toBe("rtl");
    expect(textDirection("he-IL")).toBe("rtl");
  });

  it("defaults to left to right, including for an empty tag", () => {
    expect(textDirection("en-GB")).toBe("ltr");
    expect(textDirection("")).toBe("ltr");
  });
});

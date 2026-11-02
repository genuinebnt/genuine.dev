import { describe, expect, it } from "vitest";
import { normaliseHex } from "./colorField";

describe("normaliseHex", () => {
  it("expands shorthand and lowercases", () => {
    expect(normaliseHex("#ABC")).toBe("#aabbcc");
    expect(normaliseHex("33AA99")).toBe("#33aa99");
  });
  it("rejects anything else", () => {
    expect(normaliseHex("#12345")).toBeNull();
    expect(normaliseHex("red")).toBeNull();
  });
});

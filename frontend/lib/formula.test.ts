import { describe, expect, it } from "vitest";
import { formulaParts } from "./formula";

describe("formulaParts", () => {
  it("cuts a formula where its writer left a wide space", () => {
    expect(formulaParts("a = b, \\qquad c \\le \\frac{d}{e}")).toEqual(["a = b,", "c \\le \\frac{d}{e}"]);
    expect(formulaParts("a \\quad b \\qquad c")).toEqual(["a", "b", "c"]);
  });

  it("keeps a space that is inside a group", () => {
    const grouped = "\\frac{a \\quad b}{c} + \\left( x \\quad y \\right)";
    expect(formulaParts(grouped)).toEqual([grouped]);
  });

  it("leaves a formula of several rows whole", () => {
    const rows = "a &= b \\quad c \\\\ d &= e";
    expect(formulaParts(rows)).toEqual([rows]);
  });

  it("lets a line break after a comma that has a space after it", () => {
    expect(formulaParts("f(a, b,\\; c) = 10,000")).toEqual(["f(a, \\allowbreak b,\\; \\allowbreak c) = 10,000"]);
    expect(formulaParts("\\frac{a, b}{c}")).toEqual(["\\frac{a, b}{c}"]);
  });

  it("does not take an escaped brace for a group", () => {
    expect(formulaParts("\\{ a \\quad b \\}")).toEqual(["\\{ a", "b \\}"]);
  });
});

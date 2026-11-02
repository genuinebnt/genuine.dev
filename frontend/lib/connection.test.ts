import { describe, expect, it } from "vitest";
import { isNetworkError } from "./connection";

describe("isNetworkError", () => {
  it("tells a fetch that got no answer from other failures", () => {
    expect(isNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isNetworkError(new TypeError("Load failed"))).toBe(true);
    expect(isNetworkError(new Error("POST /api/posts → 500"))).toBe(false);
    expect(isNetworkError(new TypeError("x is not a function"))).toBe(false);
  });
});

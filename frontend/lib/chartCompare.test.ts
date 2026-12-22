import { describe, expect, it } from "vitest";
import { times } from "./chartCompare";

describe("a bar as a multiple of another", () => {
  it.each([
    [14.137, "14.1×"],
    [120.4, "120×"],
    [1, "1×"],
    [0.173, "0.17×"],
    [0.001, "<0.01×"],
  ])("writes %d as %s", (ratio, written) => {
    expect(times(ratio)).toBe(written);
  });
});

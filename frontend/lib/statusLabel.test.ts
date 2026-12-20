import { describe, expect, it } from "vitest";
import { READ_PERCENT } from "./readHistory";
import { formatRank, postStatus } from "./statusLabel";

describe("postStatus", () => {
  it("is READ once the post is read to the end", () => {
    expect(postStatus(READ_PERCENT, false)).toEqual({ kind: "read" });
    expect(postStatus(100, true)).toEqual({ kind: "read" });
  });

  it("is IN PROGRESS with the rounded percent while it is being read", () => {
    expect(postStatus(61.6, false)).toEqual({ kind: "progress", percent: 62 });
  });

  it("is NEW only for a post the reader has not opened", () => {
    expect(postStatus(null, true)).toEqual({ kind: "new" });
    expect(postStatus(0, true)).toEqual({ kind: "new" });
    expect(postStatus(30, true)).toEqual({ kind: "progress", percent: 30 });
  });

  it("is nothing for an unread post that is not new", () => {
    expect(postStatus(null, false)).toBeNull();
  });
});

describe("formatRank", () => {
  it("pads to two digits and leaves longer ranks alone", () => {
    expect(formatRank(1)).toBe("01");
    expect(formatRank(12)).toBe("12");
    expect(formatRank(100)).toBe("100");
  });
});

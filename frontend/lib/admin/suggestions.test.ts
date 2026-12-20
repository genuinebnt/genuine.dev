import { describe, expect, it } from "vitest";
import { featuredSource, ideaSource } from "./suggestions";

describe("suggestion lines", () => {
  it("says how many readers asked", () => {
    expect(ideaSource({ title: "ARC vs LRU", topic: null, note: "", askers: 3 })).toBe("from 3 reader questions · tap to add");
  });

  it("says how many reads a post to feature had", () => {
    expect(featuredSource({ slug: "a", title: "A", views: 1284 })).toBe("most read in 30 d · 1,284 views · tap to add");
  });
});

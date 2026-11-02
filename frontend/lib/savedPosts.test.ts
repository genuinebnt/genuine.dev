import { describe, expect, it } from "vitest";
import { withAllAdded, withToggled } from "./savedPosts";

describe("withToggled", () => {
  it("puts a new save first and removes an existing one", () => {
    expect(withToggled(["a"], "b")).toEqual(["b", "a"]);
    expect(withToggled(["b", "a"], "b")).toEqual(["a"]);
  });
});

describe("withAllAdded", () => {
  it("puts new slugs in front in the order given and keeps those already saved where they were", () => {
    expect(withAllAdded(["b", "z"], ["a", "b", "c"])).toEqual(["a", "c", "b", "z"]);
  });
});

import { describe, expect, it } from "vitest";
import { withToggled } from "./savedPosts";

describe("withToggled", () => {
  it("puts a new save first and removes an existing one", () => {
    expect(withToggled(["a"], "b")).toEqual(["b", "a"]);
    expect(withToggled(["b", "a"], "b")).toEqual(["a"]);
  });
});

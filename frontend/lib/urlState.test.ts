import { describe, expect, it } from "vitest";
import { oneOf, readParam, withParam } from "./urlState";

describe("readParam", () => {
  const sort = oneOf(["new", "old"] as const);

  it("reads a valid value", () => {
    expect(readParam(new URLSearchParams("sort=old"), "sort", sort, "new")).toBe("old");
  });

  it("ignores a value the page does not know instead of failing", () => {
    expect(readParam(new URLSearchParams("sort=sideways"), "sort", sort, "new")).toBe("new");
  });

  it("uses the default when the param is absent", () => {
    expect(readParam(new URLSearchParams(""), "sort", sort, "new")).toBe("new");
  });
});

describe("withParam", () => {
  it("drops the param when it returns to the default, keeping other params", () => {
    const next = withParam(new URLSearchParams("sort=old&tag=rust"), "sort", "new", "new");
    expect(next.toString()).toBe("tag=rust");
  });

  it("sets a non-default value without disturbing the rest", () => {
    expect(withParam(new URLSearchParams("tag=rust"), "sort", "old", "new").toString()).toBe("tag=rust&sort=old");
  });
});

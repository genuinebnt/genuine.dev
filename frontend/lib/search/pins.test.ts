import { describe, expect, it } from "vitest";
import { withPinToggled } from "./pins";

describe("withPinToggled", () => {
  it("puts a new pin first and takes an existing one out", () => {
    expect(withPinToggled(["doc:a"], "cmd:b")).toEqual(["cmd:b", "doc:a"]);
    expect(withPinToggled(["cmd:b", "doc:a"], "cmd:b")).toEqual(["doc:a"]);
  });

  it("keeps the newest pins when there are too many", () => {
    const many = Array.from({ length: 24 }, (_, i) => `doc:${i}`);
    const next = withPinToggled(many, "doc:new");
    expect(next).toHaveLength(24);
    expect(next[0]).toBe("doc:new");
    expect(next).not.toContain("doc:23");
  });
});

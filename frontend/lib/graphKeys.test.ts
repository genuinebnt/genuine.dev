import { describe, expect, it } from "vitest";
import { nextInDirection } from "./graphKeys";

const at = (slug: string, x: number, y: number) => ({ slug, x, y });

describe("nextInDirection", () => {
  const origin = at("here", 0, 0);

  it("picks the nearest page that lies to the right", () => {
    const others = [at("far", 200, 0), at("near", 60, 10), at("left", -40, 0)];
    expect(nextInDirection(origin, others, "right")).toBe("near");
  });

  it("ignores a page that is mostly above when moving right", () => {
    expect(nextInDirection(origin, [at("above", 20, -100)], "right")).toBeNull();
  });

  it("does nothing when no page lies that way", () => {
    expect(nextInDirection(origin, [at("below", 0, 50)], "up")).toBeNull();
  });
});

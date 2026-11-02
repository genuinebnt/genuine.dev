import { describe, expect, it } from "vitest";
import { nextScrollDirection } from "./scrollDirection";

describe("nextScrollDirection", () => {
  it("follows real movement", () => {
    expect(nextScrollDirection("up", 100, 160)).toBe("down");
    expect(nextScrollDirection("down", 160, 100)).toBe("up");
  });

  it("keeps the direction through jitter", () => {
    expect(nextScrollDirection("down", 100, 97)).toBe("down");
  });
});

import { describe, expect, it } from "vitest";
import { digitsOnly, stepDigits } from "./numberField";

describe("number field", () => {
  it("strips everything but digits", () => {
    expect(digitsOnly("1e5 -3.")).toBe("153");
  });
  it("steps within the minimum", () => {
    expect(stepDigits("3", 1, 1)).toBe("4");
    expect(stepDigits("1", -1, 1)).toBe("1");
  });
  it("starts an empty field at the minimum", () => {
    expect(stepDigits("", 1, 1)).toBe("1");
    expect(stepDigits("", -1, 0)).toBe("0");
  });
});

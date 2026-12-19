import { describe, expect, it } from "vitest";
import { formatCost, parseGuestPerHour } from "./aiSettings";

describe("formatCost", () => {
  it("shows whole dollars without decimals and the rest to the cent", () => {
    expect(formatCost(10)).toBe("$10");
    expect(formatCost(3.4)).toBe("$3.40");
    expect(formatCost(0)).toBe("$0");
  });

  it("shows calls under a dollar in cents, and tiny ones to a tenth of a cent", () => {
    expect(formatCost(0.42)).toBe("42¢");
    expect(formatCost(0.004)).toBe("0.4¢");
  });
});

describe("parseGuestPerHour", () => {
  it("accepts whole numbers from 1 to the server's maximum", () => {
    expect(parseGuestPerHour(" 20 ")).toBe(20);
    expect(parseGuestPerHour("1")).toBe(1);
    expect(parseGuestPerHour("200")).toBe(200);
  });

  it("refuses zero, too many, decimals, signs and words", () => {
    for (const text of ["0", "201", "2.5", "-3", "+4", "", "many"]) expect(parseGuestPerHour(text)).toBeNull();
  });
});

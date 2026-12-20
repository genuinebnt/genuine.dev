import { describe, expect, it } from "vitest";
import { formatCost, parseGuestPerHour, parseWholeIn } from "./aiSettings";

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

describe("parseWholeIn", () => {
  it("takes a whole number inside the range the server accepts", () => {
    expect(parseWholeIn(" 30 ", 7, 365)).toBe(30);
    expect(parseWholeIn("7", 7, 365)).toBe(7);
    expect(parseWholeIn("365", 7, 365)).toBe(365);
  });

  it("refuses what the server would refuse", () => {
    for (const text of ["6", "366", "3.5", "-7", "", "a week"]) expect(parseWholeIn(text, 7, 365)).toBeNull();
  });
});

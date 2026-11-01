import { describe, expect, it } from "vitest";
import { contrastRatio, suggestPassing, worstContrast } from "./contrast";

const DARK = { name: "Dark", bg: "#06080d" };
const PAPER = { name: "Paper Light", bg: "#faf9fb" };

describe("contrastRatio", () => {
  it("is 21 for black on white and the same either way round", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
  });

  it("is 1 for a colour on itself", () => {
    expect(contrastRatio("#4a90e8", "#4a90e8")).toBe(1);
  });
});

describe("worstContrast", () => {
  it("names the background a pale colour reads worst on", () => {
    const worst = worstContrast("#d8d24a", [DARK, PAPER]);
    expect(worst.against).toBe("Paper Light");
    expect(worst.ratio).toBeLessThan(3);
  });
});

describe("suggestPassing", () => {
  it("darkens a pale colour until it clears the bar on every background", () => {
    const suggestion = suggestPassing("#d8d24a", [DARK, PAPER]);
    expect(suggestion).not.toBeNull();
    expect(worstContrast(suggestion!, [DARK, PAPER]).ratio).toBeGreaterThanOrEqual(3);
  });

  it("keeps a colour that already passes", () => {
    expect(suggestPassing("#ffffff", [DARK])).toBe("#ffffff");
  });

  it("gives up when no lightness of the hue can pass", () => {
    expect(suggestPassing("#4a90e8", [DARK, PAPER], 10)).toBeNull();
  });
});

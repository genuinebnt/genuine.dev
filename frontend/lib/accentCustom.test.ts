import { describe, expect, it } from "vitest";
import { ACCENT_CONTRAST_MIN, customAccent } from "./accentCustom";

describe("customAccent", () => {
  it("keeps a colour that is already readable in both modes only if it truly is", () => {
    const tones = customAccent("#808080");
    expect(tones.dark.ratio).toBeGreaterThanOrEqual(ACCENT_CONTRAST_MIN);
    expect(tones.light.ratio).toBeGreaterThanOrEqual(ACCENT_CONTRAST_MIN);
  });

  it("lightens a dark colour for dark themes and darkens a pale one for light themes", () => {
    expect(customAccent("#1a1a40").dark.adjusted).toBe(true);
    expect(customAccent("#f5f5a0").light.adjusted).toBe(true);
  });

  it("is readable in both modes for any extreme hex", () => {
    for (const hex of ["#000000", "#ffffff", "#ff0000", "#00ff00", "#0000ff", "#ffff00"]) {
      const tones = customAccent(hex);
      expect(tones.dark.ratio, hex).toBeGreaterThanOrEqual(ACCENT_CONTRAST_MIN);
      expect(tones.light.ratio, hex).toBeGreaterThanOrEqual(ACCENT_CONTRAST_MIN);
    }
  });

  it("leaves a colour alone in a mode where it already clears the bar", () => {
    const tones = customAccent("#e79e6b");
    expect(tones.dark.adjusted).toBe(false);
    expect(tones.dark.hex).toBe("#e79e6b");
  });
});

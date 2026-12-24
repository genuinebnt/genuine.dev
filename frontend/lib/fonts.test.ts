import { describe, expect, it } from "vitest";
import { UI_FONTS, DEFAULT_FONT_SETTINGS, googleFontsHref } from "./fonts";

const hrefFor = (change: Partial<typeof DEFAULT_FONT_SETTINGS>) => googleFontsHref({ ...DEFAULT_FONT_SETTINGS, ...change });

describe("site fonts", () => {
  it("come with every weight the pages use, so a bold title is not a faked one", () => {
    for (const font of UI_FONTS.filter((font) => font.googleFont)) {
      expect(hrefFor({ ui_font: font.key }), font.label).toContain(`family=${font.googleFont!.split(":")[0]}:wght@400;500;600;700;800`);
    }
  });

  it("fetch nothing for a font the device already has", () => {
    expect(hrefFor({ ui_font: "georgia" })).not.toContain("Georgia");
  });

  it("ask once for a code font that is also the font of the labels", () => {
    expect(hrefFor({ code_font: "jetbrains-mono" }).match(/JetBrains/g)).toHaveLength(1);
  });
});

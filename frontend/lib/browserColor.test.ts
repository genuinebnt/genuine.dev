import { describe, expect, it } from "vitest";
import { browserColor, statusBarStyle, FALLBACK_BROWSER_COLOR, BROWSER_COLOR_META_ID } from "./browserColor";
import { themeBootScript, SITE_THEME_FALLBACK } from "./theme";

describe("browserColor", () => {
  const colors = { page: "rgb(13, 15, 18)", accent: "rgb(203, 166, 247)" };

  it("takes the page background everywhere but a topic's own page", () => {
    expect(browserColor({ ...colors, onTopicPage: false })).toBe(colors.page);
  });

  it("takes the topic accent on a topic's own page", () => {
    expect(browserColor({ ...colors, onTopicPage: true })).toBe(colors.accent);
  });

  it("shows translucent status bar text on dark pages and dark text on light pages", () => {
    expect(statusBarStyle("dark")).toBe("black-translucent");
    expect(statusBarStyle("light")).toBe("default");
  });

  it("paints a first-paint colour from the boot script before the stylesheet can be read", () => {
    const script = themeBootScript(SITE_THEME_FALLBACK);
    expect(script).toContain(BROWSER_COLOR_META_ID);
    expect(script).toContain(FALLBACK_BROWSER_COLOR.light);
    expect(script).toContain(FALLBACK_BROWSER_COLOR.dark);
  });
});

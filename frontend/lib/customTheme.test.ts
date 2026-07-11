import { describe, expect, it } from "vitest";
import {
  customThemesCss,
  isLightTheme,
  luminance,
  paletteVars,
  validateCustomTheme,
  type CustomTheme,
} from "./customTheme";

const ocean: CustomTheme = { slug: "ocean", name: "Ocean", bg: "#0a1929", surface: "#0f2438", text: "#dbe7f3", accent: "#2ec4b6" };
const paper: CustomTheme = { slug: "paper", name: "Paper", bg: "#faf8f2", surface: "#ffffff", text: "#2b2b2b", accent: "#c2410c" };

describe("luminance / isLightTheme", () => {
  it("classifies dark and light backgrounds", () => {
    expect(luminance("#000000")).toBeCloseTo(0, 3);
    expect(luminance("#ffffff")).toBeCloseTo(1, 3);
    expect(isLightTheme(ocean)).toBe(false);
    expect(isLightTheme(paper)).toBe(true);
  });
});

describe("paletteVars", () => {
  it("emits the input colours verbatim and derives the rest", () => {
    const css = paletteVars(ocean);
    expect(css).toContain("--bg:#0a1929");
    expect(css).toContain("--acc:#2ec4b6");
    expect(css).toContain("--surface2:color-mix(in srgb, #0f2438, #dbe7f3 7%)");
    expect(css).toContain("--acc-bg:color-mix(in srgb, #2ec4b6 9%, transparent)");
  });

  it("inherits the light semantic family for a light theme, dark for a dark one", () => {
    expect(paletteVars(paper)).toContain("--blue:#2563eb");
    expect(paletteVars(ocean)).toContain("--blue:#60a5fa");
  });
});

describe("customThemesCss", () => {
  it("makes a data-theme rule with the right color-scheme", () => {
    const css = customThemesCss([ocean, paper]);
    expect(css).toContain('[data-theme="ocean"]{');
    expect(css).toContain("color-scheme:dark;");
    expect(css).toContain('[data-theme="paper"]{');
    expect(css).toContain("color-scheme:light;");
  });
});

describe("validateCustomTheme", () => {
  it("accepts a well-formed theme", () => {
    expect(validateCustomTheme(ocean, [])).toBeNull();
  });
  it("rejects a slug that shadows a built-in", () => {
    expect(validateCustomTheme({ ...ocean, slug: "dracula" }, [])).toMatch(/built-in/);
  });
  it("rejects a duplicate slug", () => {
    expect(validateCustomTheme(ocean, ["ocean"])).toMatch(/already exists/);
  });
  it("rejects a non-hex colour", () => {
    expect(validateCustomTheme({ ...ocean, accent: "red" }, [])).toMatch(/accent colour/);
  });
  it("rejects a bad slug shape", () => {
    expect(validateCustomTheme({ ...ocean, slug: "Ocean Blue" }, [])).toMatch(/lowercase/);
  });
});

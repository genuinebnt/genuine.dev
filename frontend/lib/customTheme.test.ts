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
  it("emits the input colours verbatim and derives structural tokens from them", () => {
    const css = paletteVars(ocean);
    expect(css).toContain("--bg:#0a1929");
    expect(css).toContain("--acc-base:#2ec4b6");
    expect(css).toContain("--acc:var(--acc-base)");
    expect(css).toContain("--surface2:color-mix(in srgb, var(--surface), var(--text) 7%)");
    expect(css).toContain("--acc-bg:color-mix(in srgb, var(--acc) 9%, transparent)");
  });

  it("takes the semantic family's saturation from the accent at a fixed hue, lighter for a light theme", () => {
    expect(paletteVars(paper)).toContain("hsl(from var(--acc-base) 215 s 40%)");
    expect(paletteVars(ocean)).toContain("hsl(from var(--acc-base) 215 s 68%)");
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
    expect(validateCustomTheme({ ...ocean, slug: "nord" }, [])).toMatch(/built-in/);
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

import { parseWildTheme } from "./customTheme";

describe("parseWildTheme", () => {
  it("imports a VS Code color theme", () => {
    const vscode = {
      name: "Night Owl",
      colors: {
        "editor.background": "#011627",
        "editor.foreground": "#d6deeb",
        "sideBar.background": "#011321",
        "button.background": "#7e57c2",
      },
    };
    expect(parseWildTheme(vscode)).toEqual({
      name: "Night Owl",
      bg: "#011627",
      surface: "#011321",
      text: "#d6deeb",
      accent: "#7e57c2",
    });
  });

  it("imports a base16 scheme and expands #rgb", () => {
    const base16 = { scheme: "Ocean", base00: "#2b3", base01: "#343d46", base05: "#c0c5ce", base0D: "#8fa1b3" };
    const out = parseWildTheme(base16)!;
    expect(out.name).toBe("Ocean");
    expect(out.bg).toBe("#22bb33"); // #2b3 expands to #22bb33
    expect(out.accent).toBe("#8fa1b3"); // base0D
  });

  it("imports a terminal palette", () => {
    const term = { name: "Solar", background: "#002b36", foreground: "#839496", color4: "#268bd2" };
    expect(parseWildTheme(term)).toMatchObject({ bg: "#002b36", text: "#839496", accent: "#268bd2" });
  });

  it("strips an 8-digit alpha hex", () => {
    const vscode = { colors: { "editor.background": "#1e1e1eff", "editor.foreground": "#ffffffcc" } };
    expect(parseWildTheme(vscode)?.bg).toBe("#1e1e1e");
  });

  it("returns null for an unrecognised shape", () => {
    expect(parseWildTheme({ hello: "world" })).toBeNull();
    expect(parseWildTheme("nope")).toBeNull();
  });
});

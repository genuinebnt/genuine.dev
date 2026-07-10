import { describe, expect, it } from "vitest";
import { resolveTheme, type ThemeInputs, type SiteTheme } from "./theme";

const site: SiteTheme = { theme: "midnight", accent: "#7c8cff", page_overrides: {} };

function inputs(overrides: Partial<ThemeInputs> = {}): ThemeInputs {
  return {
    site,
    override: undefined,
    sessionTheme: null,
    sessionAccent: null,
    systemPrefersLight: false,
    ...overrides,
  };
}

describe("resolveTheme precedence", () => {
  it("falls back to the site default with nothing else set", () => {
    expect(resolveTheme(inputs())).toEqual({ theme: "midnight", accent: "#7c8cff", perTopic: false });
  });

  it("resolves an `auto` site default against the system preference", () => {
    const auto: SiteTheme = { ...site, theme: "auto" };
    expect(resolveTheme(inputs({ site: auto, systemPrefersLight: true })).theme).toBe("light");
    expect(resolveTheme(inputs({ site: auto, systemPrefersLight: false })).theme).toBe("dark");
  });

  it("applies a page override over the site default", () => {
    const override = { theme: "matrix" as const, accent: "#00d4a4" };
    expect(resolveTheme(inputs({ override }))).toEqual({
      theme: "matrix",
      accent: "#00d4a4",
      perTopic: false,
    });
  });

  it("lets a session theme win over a page override", () => {
    // The bug this fixes: the navbar picker did nothing on pages that had an override.
    const override = { theme: "matrix" as const, accent: "#00d4a4" };
    expect(resolveTheme(inputs({ override, sessionTheme: "sepia" })).theme).toBe("sepia");
  });

  it("lets a session accent win over a page override accent", () => {
    const override = { accent: "#00d4a4" };
    const out = resolveTheme(inputs({ override, sessionAccent: "#ff0055" }));
    expect(out.accent).toBe("#ff0055");
    expect(out.perTopic).toBe(false);
  });

  it("honours a per-topic page override only when no session accent shadows it", () => {
    const perTopic = { accent: "per-topic" };
    expect(resolveTheme(inputs({ override: perTopic }))).toEqual({
      theme: "midnight",
      accent: null,
      perTopic: true,
    });
    // A session accent turns per-topic tinting off.
    expect(resolveTheme(inputs({ override: perTopic, sessionAccent: "#ff0055" })).perTopic).toBe(false);
  });

  it("ignores a session theme that isn't a known palette", () => {
    expect(resolveTheme(inputs({ sessionTheme: "bogus" })).theme).toBe("midnight");
  });
});

import { describe, expect, it } from "vitest";
import { pickableFamilies, resolveTheme, themeBootScript, type SiteTheme } from "./theme";
import { DEFAULT_SITE_LAYOUT } from "./siteLayout";

const site: SiteTheme = { theme: "nord", reader_families: ["genuine", "nord", "marginal"], accent_words: true };

function inputs(overrides: Partial<Parameters<typeof resolveTheme>[0]> = {}) {
  return { site, sessionTheme: null, sessionAccent: null, systemPrefersLight: false, ...overrides };
}

describe("resolveTheme precedence", () => {
  it("uses the owner's family in the reader's system mode", () => {
    expect(resolveTheme(inputs()).theme).toBe("nord");
    expect(resolveTheme(inputs({ systemPrefersLight: true })).theme).toBe("nord-light");
  });

  it("lets the reader's session theme win over the owner's family", () => {
    expect(resolveTheme(inputs({ sessionTheme: "rose" })).theme).toBe("rose");
  });

  it("ignores a session theme that isn't a known palette", () => {
    expect(resolveTheme(inputs({ sessionTheme: "bogus" })).theme).toBe("nord");
  });

  it("keeps the theme's own accent unless the reader picked one", () => {
    expect(resolveTheme(inputs()).accent).toBeNull();
    expect(resolveTheme(inputs({ sessionAccent: "teal" })).accent).toBe("teal");
  });
});

describe("pickableFamilies", () => {
  it("offers only the owner's picks, in catalogue order", () => {
    expect(pickableFamilies(site).map((f) => f.key)).toEqual(["genuine", "nord", "marginal"]);
  });

  it("falls back to every family rather than an empty picker", () => {
    expect(pickableFamilies({ ...site, reader_families: [] }).length).toBeGreaterThan(1);
  });
});

/**
 * Runs the generated boot script in a sandbox with stubbed DOM globals and reports
 * what it applied, so it can be compared against `resolveTheme`: the two MUST agree
 * or a visitor sees the theme flash on hydration.
 */
function runBootScript(
  theme: SiteTheme,
  session: { theme?: string; accent?: string } = {},
  systemLight = false,
) {
  const attrs: Record<string, string> = {};
  const style: Record<string, string> = {};
  const dataset: Record<string, string> = {};
  const documentElement = {
    setAttribute(k: string, v: string) {
      attrs[k] = v;
    },
    removeAttribute(k: string) {
      delete attrs[k];
    },
    dataset,
    classList: { add() {}, remove() {} },
    style: {
      setProperty(k: string, v: string) {
        style[k] = v;
      },
      removeProperty(k: string) {
        delete style[k];
      },
    },
  };
  const sessionValues = new Map<string, string>();
  if (session.theme) sessionValues.set("themeSession", session.theme);
  if (session.accent) sessionValues.set("accentSession", session.accent);

  const run = new Function(
    "document",
    "window",
    "sessionStorage",
    "localStorage",
    "matchMedia",
    themeBootScript(theme, {}, undefined, { ...DEFAULT_SITE_LAYOUT, index_pages: 1280 }),
  );
  run(
    { documentElement },
    {},
    { getItem: (k: string) => sessionValues.get(k) ?? null },
    { getItem: () => null },
    () => ({ matches: systemLight }),
  );
  return { attrs, style, dataset };
}

describe("themeBootScript / resolveTheme parity", () => {
  it("matches resolveTheme for the owner's default, dark and light", () => {
    for (const light of [false, true]) {
      const applied = runBootScript(site, {}, light);
      expect(applied.attrs["data-theme"]).toBe(resolveTheme(inputs({ systemPrefersLight: light })).theme);
      expect(applied.attrs["data-accent"]).toBeUndefined();
    }
  });

  it("matches resolveTheme when the reader picked a theme and accent", () => {
    const applied = runBootScript(site, { theme: "rose", accent: "teal" });
    const expected = resolveTheme(inputs({ sessionTheme: "rose", sessionAccent: "teal" }));
    expect(applied.attrs["data-theme"]).toBe(expected.theme);
    expect(applied.attrs["data-accent"]).toBe(expected.accent);
  });

  it("stills the accent words only when the owner switched them off", () => {
    expect(runBootScript(site).dataset.accentWords).toBeUndefined();
    expect(runBootScript({ ...site, accent_words: false }).dataset.accentWords).toBe("off");
  });

  it("sets the owner's page widths before first paint", () => {
    const { style, dataset } = runBootScript(site);
    expect(style["--read-w"]).toBe("720px");
    expect(style["--page-w-index"]).toBe("1280px");
    expect(style["--rail-lw"]).toBe("360px");
    expect(dataset.postRails).toBe("both");
  });
});

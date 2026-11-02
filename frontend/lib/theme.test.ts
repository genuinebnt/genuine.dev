import { describe, expect, it } from "vitest";
import { MOTION_PREFS_KEY } from "./motion";
import { STORAGE, pickableFamilies, resolveTheme, themeBootScript, type SiteTheme } from "./theme";
import { DEFAULT_SITE_LAYOUT } from "./siteLayout";

const site: SiteTheme = { theme: "nord", reader_families: ["genuine", "nord", "marginal"], accent_words: true };

function inputs(overrides: Partial<Parameters<typeof resolveTheme>[0]> = {}) {
  return { site, sessionFamily: null, sessionMode: null, sessionAccent: null, systemPrefersLight: false, ...overrides };
}

describe("resolveTheme precedence", () => {
  it("uses the owner's family in the reader's system mode", () => {
    expect(resolveTheme(inputs()).theme).toBe("nord");
    expect(resolveTheme(inputs({ systemPrefersLight: true })).theme).toBe("nord-light");
  });

  it("lets the reader's family win over the owner's, still following the system", () => {
    expect(resolveTheme(inputs({ sessionFamily: "rose" })).theme).toBe("rose");
    expect(resolveTheme(inputs({ sessionFamily: "rose", systemPrefersLight: true })).theme).toBe("rose-light");
  });

  it("lets the reader's mode win over the system's", () => {
    expect(resolveTheme(inputs({ sessionMode: "dark", systemPrefersLight: true })).theme).toBe("nord");
    expect(resolveTheme(inputs({ sessionMode: "light" })).theme).toBe("nord-light");
  });

  it("ignores a session family or mode it doesn't know", () => {
    expect(resolveTheme(inputs({ sessionFamily: "bogus", sessionMode: "sepia" })).theme).toBe("nord");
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
  session: { family?: string; mode?: string; accent?: string; tones?: string } = {},
  systemLight = false,
  motion: string | null = null,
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
  if (session.family) sessionValues.set(STORAGE.sessionFamily, session.family);
  if (session.mode) sessionValues.set(STORAGE.sessionMode, session.mode);
  if (session.accent) sessionValues.set(STORAGE.sessionAccent, session.accent);
  if (session.tones) sessionValues.set(STORAGE.sessionAccentTones, session.tones);

  const run = new Function(
    "document",
    "window",
    "sessionStorage",
    "localStorage",
    "matchMedia",
    themeBootScript(theme, undefined, { ...DEFAULT_SITE_LAYOUT, index_pages: 1280 }),
  );
  run(
    { documentElement },
    {},
    { getItem: (k: string) => sessionValues.get(k) ?? null },
    { getItem: (k: string) => (k === MOTION_PREFS_KEY ? motion : null) },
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

  it("matches resolveTheme when the reader picked a family, mode and accent", () => {
    for (const light of [false, true]) {
      const applied = runBootScript(site, { family: "rose", mode: "light", accent: "teal" }, light);
      const expected = resolveTheme(
        inputs({ sessionFamily: "rose", sessionMode: "light", sessionAccent: "teal", systemPrefersLight: light }),
      );
      expect(applied.attrs["data-theme"]).toBe(expected.theme);
      expect(applied.attrs["data-accent"]).toBe(expected.accent);
    }
  });

  it("applies a custom accent's adjusted dark and light values, and ignores one without them", () => {
    const applied = runBootScript(site, { accent: "#336699", tones: "#6699cc,#224466" });
    expect(applied.attrs["data-accent"]).toBe("custom");
    expect(applied.style).toMatchObject({ "--acc-custom-dark": "#6699cc", "--acc-custom-light": "#224466" });
    expect(runBootScript(site, { accent: "#336699" }).attrs["data-accent"]).toBeUndefined();
  });

  it("stills the accent words when the owner switched them off, unless the reader turned them on", () => {
    expect(runBootScript(site).dataset.accentWords).toBeUndefined();
    expect(runBootScript({ ...site, accent_words: false }).dataset.accentWords).toBe("off");
    const readerOn = runBootScript({ ...site, accent_words: false }, {}, false, JSON.stringify({ accentWords: true }));
    expect(readerOn.dataset.accentWords).toBeUndefined();
  });

  it("applies the reader's reduce motion before first paint", () => {
    expect(runBootScript(site, {}, false, JSON.stringify({ reduceMotion: true })).dataset.motion).toBe("reduce");
    expect(runBootScript(site).dataset.motion).toBeUndefined();
  });

  it("sets the owner's page widths before first paint", () => {
    const { style, dataset } = runBootScript(site);
    expect(style["--read-w"]).toBe("720px");
    expect(style["--page-w-index"]).toBe("1280px");
    expect(style["--rail-lw"]).toBe("360px");
    expect(dataset.postRails).toBe("both");
  });
});

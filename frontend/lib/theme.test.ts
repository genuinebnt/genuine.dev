import { describe, expect, it } from "vitest";
import { customAccent } from "./accentCustom";
import { MOTION_PREFS_KEY } from "./motion";
import { THEME_MODES, THEME_PREFS_KEY, modeAfter, parseThemePrefs, pickableFamilies, resolveTheme, themeBootScript, type SiteTheme, type ThemeMode, type ThemePrefs, SITE_THEME_FALLBACK } from "./theme";
import { DEFAULT_SITE_LAYOUT } from "./siteLayout";

const site: SiteTheme = {
  default_mode: "system",
  dark_theme: "nord",
  dark_accent: null,
  light_theme: "nord",
  light_accent: null,
  reader_families: ["genuine", "nord", "marginal"],
  accent_words: true,
};
/** Another family and accent in each mode; the light accent is a custom colour. */
const apart: SiteTheme = { ...site, dark_accent: "teal", light_theme: "marginal", light_accent: "#336699" };

function inputs(prefs: ThemePrefs = {}, systemPrefersLight = false) {
  return { site, prefs, systemPrefersLight };
}

describe("resolveTheme precedence", () => {
  it("uses the owner's family in the device's light or dark", () => {
    expect(resolveTheme(inputs()).theme).toBe("nord");
    expect(resolveTheme(inputs({}, true)).theme).toBe("nord-light");
  });

  it("uses the owner's own family and accent for each mode, whether the device or the reader chose it", () => {
    const at = (prefs: ThemePrefs, systemPrefersLight: boolean) => resolveTheme({ site: apart, prefs, systemPrefersLight });
    expect(at({}, false)).toEqual({ theme: "nord", accent: "teal", accentIsDefault: true });
    expect(at({}, true)).toEqual({ theme: "marginal-light", accent: "#336699", accentIsDefault: true });
    expect(at({ mode: "light" }, false).theme).toBe("marginal-light");
  });

  it("opens in the owner's mode whatever the device says, unless the reader picked one, the device's included", () => {
    const at = (prefs: ThemePrefs) => resolveTheme({ site: { ...apart, default_mode: "dark" }, prefs, systemPrefersLight: true }).theme;
    expect(at({})).toBe("nord");
    expect(at({ mode: "light" })).toBe("marginal-light");
    expect(at({ mode: "system" })).toBe("marginal-light");
  });

  it("keeps the owner's accent to the default it was chosen for", () => {
    const picked = resolveTheme({ site: apart, prefs: { family: "genuine" }, systemPrefersLight: false });
    expect(picked).toEqual({ theme: "genuine", accent: null, accentIsDefault: false });
  });

  it("lets the reader's accent win over the owner's", () => {
    const picked = resolveTheme({ site: apart, prefs: { accent: "rose" }, systemPrefersLight: false });
    expect(picked).toMatchObject({ accent: "rose", accentIsDefault: false });
  });

  it("lets the reader's family win over the owner's, still following the device", () => {
    expect(resolveTheme(inputs({ family: "marginal" })).theme).toBe("marginal");
    expect(resolveTheme(inputs({ family: "marginal" }, true)).theme).toBe("marginal-light");
  });

  it("lets the reader's mode win over the device's", () => {
    expect(resolveTheme(inputs({ mode: "dark" }, true)).theme).toBe("nord");
    expect(resolveTheme(inputs({ mode: "light" })).theme).toBe("nord-light");
  });

  it("drops a kept family the owner no longer offers", () => {
    expect(resolveTheme(inputs({ family: "rose" })).theme).toBe("nord");
  });

  it("keeps the theme's own accent unless the reader picked one", () => {
    expect(resolveTheme(inputs()).accent).toBeNull();
    expect(resolveTheme(inputs({ accent: "teal" })).accent).toBe("teal");
  });
});

describe("modeAfter", () => {
  const round = (systemPrefersLight: boolean) => {
    const steps: ThemeMode[] = ["system"];
    for (let press = 0; press < 3; press++) steps.push(modeAfter(steps[press], systemPrefersLight));
    return steps;
  };

  it("goes through all three, and leaves system for the look the device is not in", () => {
    expect(round(false)).toEqual(["system", "light", "dark", "system"]);
    expect(round(true)).toEqual(["system", "dark", "light", "system"]);
  });
});

describe("parseThemePrefs", () => {
  it("reads nothing from a missing or broken value", () => {
    for (const raw of [null, "{", "7"]) expect(Object.values(parseThemePrefs(raw)).filter(Boolean)).toEqual([]);
  });

  it("drops fields of the wrong shape", () => {
    expect(parseThemePrefs(JSON.stringify({ family: 1, mode: "sepia", tones: ["#000000"] }))).toEqual({});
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
  prefs: ThemePrefs = {},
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
  const stored: Record<string, string | null> = { [THEME_PREFS_KEY]: JSON.stringify(prefs), [MOTION_PREFS_KEY]: motion };

  const run = new Function(
    "document",
    "window",
    "localStorage",
    "matchMedia",
    themeBootScript(theme, undefined, { ...DEFAULT_SITE_LAYOUT, index_pages: 1280 }),
  );
  run({ documentElement }, {}, { getItem: (k: string) => stored[k] ?? null }, () => ({ matches: systemLight }));
  return { attrs, style, dataset };
}

describe("swapping light and dark", () => {
  /** What the page was asked to do, in order: `measure` is the moment the browser settles the new colours. */
  function swap(from: string, to: string): string[] {
    const steps: string[] = [];
    const dataset = new Proxy<Record<string, string>>({}, {
      set: (target, key: string, value: string) => Boolean(key === "recolour" && steps.push("hold fades")) || Reflect.set(target, key, value),
      deleteProperty: (target, key: string) => Boolean(key === "recolour" && steps.push("release fades")) || Reflect.deleteProperty(target, key),
    });
    const documentElement = {
      dataset,
      setAttribute: (name: string, value: string) => name === "data-theme" && steps.push(value),
      removeAttribute() {},
      classList: { add() {}, remove() {} },
      style: { setProperty() {}, removeProperty() {} },
    };
    const body = { get offsetHeight() { return steps.push("measure"); } };
    const page: { __setTheme?: (theme: string) => void } = {};
    new Function("document", "window", "localStorage", "matchMedia", themeBootScript(site))(
      { documentElement, body }, page, { getItem: () => null }, () => ({ matches: false }),
    );
    page.__setTheme?.(from);
    steps.length = 0;
    page.__setTheme?.(to);
    return steps;
  }

  it("holds every fade off until the new colours are settled", () => {
    expect(swap("genuine", "nord-light")).toEqual(["hold fades", "nord-light", "measure", "release fades"]);
    expect(swap("genuine-light", "genuine")).toEqual(["hold fades", "genuine", "measure", "release fades"]);
  });

  it("leaves a change of family within one mode to fade as before", () => {
    expect(swap("genuine", "nord")).toEqual(["nord"]);
  });
});

describe("themeBootScript / resolveTheme parity", () => {
  it("matches resolveTheme for the owner's default, dark and light", () => {
    for (const light of [false, true]) {
      const applied = runBootScript(site, {}, light);
      expect(applied.attrs["data-theme"]).toBe(resolveTheme(inputs({}, light)).theme);
      expect(applied.attrs["data-accent"]).toBeUndefined();
    }
  });

  it("matches resolveTheme when the reader picked a family, mode and accent", () => {
    const prefs: ThemePrefs = { family: "marginal", mode: "light", accent: "teal" };
    for (const light of [false, true]) {
      const applied = runBootScript(site, prefs, light);
      const expected = resolveTheme(inputs(prefs, light));
      expect(applied.attrs["data-theme"]).toBe(expected.theme);
      expect(applied.attrs["data-accent"]).toBe(expected.accent);
    }
  });

  it("matches resolveTheme for defaults set apart, and marks the owner's accent", () => {
    for (const light of [false, true]) {
      for (const prefs of [{}, { family: "genuine" }, { family: "marginal" }, { accent: "rose" }, { mode: "dark" }] as ThemePrefs[]) {
        const applied = runBootScript(apart, prefs, light);
        const expected = resolveTheme({ site: apart, prefs, systemPrefersLight: light });
        const accent = expected.accent?.startsWith("#") ? "custom" : (expected.accent ?? undefined);
        expect(applied.attrs["data-theme"]).toBe(expected.theme);
        expect(applied.attrs["data-accent"]).toBe(accent);
        expect("data-accent-default" in applied.attrs).toBe(expected.accentIsDefault);
      }
    }
  });

  it("matches resolveTheme for every default mode, device and pick", () => {
    for (const default_mode of THEME_MODES) {
      for (const light of [false, true]) {
        for (const mode of [undefined, ...THEME_MODES]) {
          const opened = { ...apart, default_mode };
          const applied = runBootScript(opened, { mode }, light);
          expect(applied.attrs["data-theme"]).toBe(resolveTheme({ site: opened, prefs: { mode }, systemPrefersLight: light }).theme);
          expect(applied.dataset.themeMode).toBe(mode ?? default_mode);
        }
      }
    }
  });

  it("carries the readable value of the owner's custom accent", () => {
    const { style } = runBootScript(apart, {}, true);
    expect(style["--acc-custom-light"]).toBe(customAccent("#336699").light.hex);
  });

  it("matches resolveTheme for a family the owner no longer offers", () => {
    expect(runBootScript(site, { family: "rose" }).attrs["data-theme"]).toBe(resolveTheme(inputs({ family: "rose" })).theme);
  });

  it("applies a custom accent's adjusted dark and light values, and ignores one without them", () => {
    const applied = runBootScript(site, { accent: "#336699", tones: ["#6699cc", "#224466"] });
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

describe("the Readable font switch that became the Clear font", () => {
  const boot = (stored: Record<string, string>) => {
    const dataset: Record<string, string> = {};
    const documentElement = { setAttribute() {}, removeAttribute() {}, dataset, classList: { add() {}, remove() {} }, style: { setProperty() {}, removeProperty() {} } };
    const storage = { getItem: (key: string) => stored[key] ?? null, setItem: (key: string, value: string) => void (stored[key] = value) };
    new Function("document", "window", "localStorage", "matchMedia", themeBootScript(SITE_THEME_FALLBACK))({ documentElement }, {}, storage, () => ({ matches: false }));
    return dataset.fontFamily;
  };

  it("moves over once, keeps the other choices, and leaves a later pick alone", () => {
    const stored: Record<string, string> = { comfortPrefs: '{"readableFont":true,"zoom":"110"}', readingPrefs: '{"fontFamily":"sans","proseWidth":"wide"}' };
    expect(boot(stored)).toBe("clear");
    expect(JSON.parse(stored.comfortPrefs)).toEqual({ zoom: "110" });
    expect(JSON.parse(stored.readingPrefs)).toEqual({ fontFamily: "clear", proseWidth: "wide" });

    stored.readingPrefs = '{"fontFamily":"serif"}';
    expect(boot(stored)).toBe("serif");
  });
});

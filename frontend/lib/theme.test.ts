import { describe, expect, it } from "vitest";
import {
  matchPageKey,
  resolveTheme,
  resolveThemeForPath,
  themeBootScript,
  type ThemeInputs,
  type SiteTheme,
} from "./theme";

const site: SiteTheme = { theme: "nord", accent: "#7c8cff", page_overrides: {} };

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
    expect(resolveTheme(inputs())).toEqual({ theme: "nord", accent: "#7c8cff", perTopic: false });
  });

  it("resolves an `auto` site default against the system preference", () => {
    const auto: SiteTheme = { ...site, theme: "auto" };
    expect(resolveTheme(inputs({ site: auto, systemPrefersLight: true })).theme).toBe("genuine-light");
    expect(resolveTheme(inputs({ site: auto, systemPrefersLight: false })).theme).toBe("genuine");
  });

  it("applies a page override over the site default", () => {
    const override = { theme: "gruvbox" as const, accent: "#00d4a4" };
    expect(resolveTheme(inputs({ override }))).toEqual({
      theme: "gruvbox",
      accent: "#00d4a4",
      perTopic: false,
    });
  });

  it("lets a session theme win over a page override", () => {
    // The bug this fixes: the navbar picker did nothing on pages that had an override.
    const override = { theme: "gruvbox" as const, accent: "#00d4a4" };
    expect(resolveTheme(inputs({ override, sessionTheme: "rose" })).theme).toBe("rose");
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
      theme: "nord",
      accent: null,
      perTopic: true,
    });
    // A session accent turns per-topic tinting off.
    expect(resolveTheme(inputs({ override: perTopic, sessionAccent: "#ff0055" })).perTopic).toBe(false);
  });

  it("ignores a session theme that isn't a known palette", () => {
    expect(resolveTheme(inputs({ sessionTheme: "bogus" })).theme).toBe("nord");
  });
});

/**
 * Runs the generated boot script in a sandbox with stubbed DOM globals and reports
 * what it applied, so it can be compared against `resolveTheme` — the two MUST agree
 * or a visitor sees the theme flash on hydration (see themeBootScript's doc comment).
 */
function runBootScript(
  site: SiteTheme,
  path: string,
  session: { theme?: string; accent?: string } = {},
): { theme: string | null; accent: string | null } {
  const attrs: Record<string, string> = {};
  const style: Record<string, string> = {};
  const documentElement = {
    setAttribute(k: string, v: string) {
      attrs[k] = v;
    },
    removeAttribute(k: string) {
      delete attrs[k];
    },
    dataset: {} as Record<string, string>,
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
    "location",
    themeBootScript(site),
  );
  run(
    { documentElement },
    {},
    { getItem: (k: string) => sessionValues.get(k) ?? null },
    { getItem: () => null },
    () => ({ matches: false }),
    { pathname: path },
  );

  return { theme: attrs["data-theme"] ?? null, accent: style["--acc"] ?? null };
}

describe("matchPageKey", () => {
  it("maps known top-level pages to their override key", () => {
    expect(matchPageKey("/")).toBe("home");
    expect(matchPageKey("/writing")).toBe("writing");
    expect(matchPageKey("/writing/some-post")).toBe("posts");
    expect(matchPageKey("/projects")).toBe("projects");
    expect(matchPageKey("/about")).toBe("about");
    expect(matchPageKey("/now")).toBe("about");
    expect(matchPageKey("/uses")).toBe("about");
  });

  it("returns null for paths with no page override, including admin", () => {
    // Regression check: admin pages used to have a dedicated early-return here
    // (removed this session) that skipped theming entirely, which is why the
    // admin theme toggle/hard-reload didn't work. `matchPageKey` needs no
    // admin-specific branch — it's simply not one of the known page keys,
    // exactly like any other unmatched route.
    expect(matchPageKey("/admin")).toBeNull();
    expect(matchPageKey("/admin/settings/ai")).toBeNull();
    expect(matchPageKey("/wiki")).toBeNull();
    expect(matchPageKey("/series")).toBeNull();
  });
});

describe("resolveThemeForPath (no window — SSR/node fallback)", () => {
  it("falls back to the site default with no page override", () => {
    expect(resolveThemeForPath("/admin")).toEqual({
      theme: "genuine",
      accent: "",
      perTopic: false,
    });
  });

  it("applies the projects page's static accent default", () => {
    expect(resolveThemeForPath("/projects")).toEqual({
      theme: "genuine",
      accent: "#7c8cff",
      perTopic: false,
    });
  });

  it("applies the posts page's per-topic default", () => {
    expect(resolveThemeForPath("/writing/some-post")).toEqual({
      theme: "genuine",
      accent: null,
      perTopic: true,
    });
  });

  it("resolves an admin path exactly like any other unmatched route", () => {
    expect(resolveThemeForPath("/admin/settings/ai")).toEqual(resolveThemeForPath("/wiki"));
  });
});

describe("themeBootScript / resolveTheme parity", () => {
  const site: SiteTheme = { theme: "nord", mode: "auto", accent: "#7c8cff", page_overrides: {} };

  it("matches resolveTheme for the site default", () => {
    const expected = resolveTheme(inputs({ site }));
    const applied = runBootScript(site, "/");
    expect(applied.theme).toBe(expected.theme);
    expect(applied.accent).toBe(expected.accent);
  });

  it("matches resolveTheme for a page override", () => {
    const overridden: SiteTheme = {
      ...site,
      page_overrides: { home: { theme: "gruvbox", accent: "#00d4a4" } },
    };
    const expected = resolveTheme(
      inputs({ site: overridden, override: overridden.page_overrides.home }),
    );
    const applied = runBootScript(overridden, "/");
    expect(applied.theme).toBe(expected.theme);
    expect(applied.accent).toBe(expected.accent);
  });

  it("matches resolveTheme when a session override shadows a page override", () => {
    const overridden: SiteTheme = {
      ...site,
      page_overrides: { home: { theme: "gruvbox", accent: "#00d4a4" } },
    };
    const expected = resolveTheme(
      inputs({
        site: overridden,
        override: overridden.page_overrides.home,
        sessionTheme: "rose",
        sessionAccent: "#ff0055",
      }),
    );
    const applied = runBootScript(overridden, "/", { theme: "rose", accent: "#ff0055" });
    expect(applied.theme).toBe(expected.theme);
    expect(applied.accent).toBe(expected.accent);
  });

  it("matches resolveTheme for a per-topic page override (no --acc set)", () => {
    const perTopic: SiteTheme = {
      ...site,
      page_overrides: { posts: { accent: "per-topic" } },
    };
    const expected = resolveTheme(inputs({ site: perTopic, override: perTopic.page_overrides.posts }));
    const applied = runBootScript(perTopic, "/writing/some-post");
    expect(applied.theme).toBe(expected.theme);
    expect(applied.accent).toBe(expected.accent);
    expect(expected.perTopic).toBe(true);
    expect(applied.accent).toBeNull();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  NAVBAR_STORAGE_KEY,
  defaultNavbarSettings,
  isSectionActive,
  readNavbarSettings,
  visibleSections,
  widgetsForSide,
  type NavbarSettings,
} from "./navbar";

// The suite runs in Node (vitest.config.ts), so stand in for the two browser
// globals `readNavbarSettings` touches rather than pulling in a DOM environment.
const stored = new Map<string, string>();

beforeEach(() => {
  stored.clear();
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});

function store(value: unknown) {
  localStorage.setItem(NAVBAR_STORAGE_KEY, JSON.stringify(value));
}

describe("section activation", () => {
  it("matches a section by its own href prefix", () => {
    expect(isSectionActive("blog", "/blog/rust-ownership")).toBe(true);
    expect(isSectionActive("blog", "/series/rust")).toBe(false);
  });

  it("lights up About for its aliased standalone pages", () => {
    expect(isSectionActive("about", "/now")).toBe(true);
    expect(isSectionActive("about", "/uses")).toBe(true);
  });

  it("does not treat an alias as a prefix", () => {
    expect(isSectionActive("about", "/nowhere")).toBe(false);
  });
});

describe("visibleSections", () => {
  it("drops disabled sections and honours the configured order", () => {
    const settings = defaultNavbarSettings();
    settings.sections.wiki.enabled = false;
    settings.sections.about.order = -1;

    const labels = visibleSections(settings).map((s) => s.label);
    expect(labels[0]).toBe("About");
    expect(labels).not.toContain("Wiki");
  });

  it("prefers a custom label but falls back when it is blank", () => {
    const settings = defaultNavbarSettings();
    settings.sections.blog.label = "  Writing  ";
    settings.sections.series.label = "   ";

    const byId = Object.fromEntries(visibleSections(settings).map((s) => [s.id, s.label]));
    expect(byId.blog).toBe("Writing");
    expect(byId.series).toBe("Series");
  });
});

describe("widgetsForSide", () => {
  it("returns only enabled widgets for the requested cluster, in order", () => {
    const settings = defaultNavbarSettings();
    settings.widgets.clock.side = "left";
    settings.widgets.search.enabled = false;

    expect(widgetsForSide(settings, "left")).toEqual(["clock"]);
    expect(widgetsForSide(settings, "right")).not.toContain("search");
    expect(widgetsForSide(settings, "right")).not.toContain("clock");
  });

  it("filters widgets that opted out of admin pages", () => {
    const settings = defaultNavbarSettings();
    expect(widgetsForSide(settings, "right", { admin: true })).not.toContain("theme");
    expect(widgetsForSide(settings, "right")).toContain("theme");
  });
});

describe("readNavbarSettings", () => {
  it("fills fields absent from settings written by the collapsible-tray layout", () => {
    store({
      widgets: {
        clock: { enabled: true, order: 0, showCollapsed: false, showInAdmin: false },
      },
    });

    const settings = readNavbarSettings();
    expect(settings.widgets.clock.side).toBe("right");
    expect(settings.widgets.clock.showInAdmin).toBe(false);
    expect(settings.layout).toEqual(defaultNavbarSettings().layout);
    expect(settings.sections.blog.enabled).toBe(true);
  });

  it("rejects layout values outside the allowed set", () => {
    store({ layout: { linkStyle: "neon", density: "roomy", corner: 7 } });

    const { layout } = readNavbarSettings();
    expect(layout.linkStyle).toBe("ghost");
    expect(layout.corner).toBe("soft");
    expect(layout.density).toBe("roomy");
  });

  it("falls back to defaults on unparseable storage", () => {
    localStorage.setItem(NAVBAR_STORAGE_KEY, "{not json");
    expect(readNavbarSettings()).toEqual(defaultNavbarSettings());
  });

  it("round-trips a fully customised bar", () => {
    const custom: NavbarSettings = defaultNavbarSettings();
    custom.layout = {
      linkStyle: "boxed",
      density: "compact",
      corner: "round",
      dividers: false,
      hideOnScroll: false,
      adminEntry: "hidden",
    };
    custom.sections.graph = { enabled: false, order: 6, label: "Map" };
    custom.widgets.pomodoro = {
      enabled: true,
      order: 0,
      side: "left",
      showInAdmin: true,
      hideOnNarrow: false,
    };
    store(custom);

    expect(readNavbarSettings()).toEqual(custom);
  });
});

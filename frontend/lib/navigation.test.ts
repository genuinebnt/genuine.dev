import { describe, expect, it } from "vitest";
import {
  activeTab,
  areaForPath,
  areaProgress,
  defaultNavigation,
  editHref,
  isSeriesPrintPath,
  parseNavigation,
  readableSlug,
  seriesNeighbours,
  tabsFor,
  type NavSummary,
} from "./navigation";

const summary: NavSummary = {
  writing: ["a", "b", "c", "d"],
  series: [
    { slug: "db", name: "db", slugs: ["a", "b"] },
    { slug: "net", name: "net", slugs: ["c"] },
  ],
  wiki: [{ book: "w1", pages: ["w1", "w2"] }],
  published: [], new_this_week: 1,
  topics: 2,
};

describe("areaForPath", () => {
  it("places detail routes under their area", () => {
    expect(areaForPath("/writing/lock-free-queue")).toBe("writing");
    expect(areaForPath("/discover")).toBe("explore");
    expect(areaForPath("/guestbook")).toBe("explore");
    expect(areaForPath("/til/a-note")).toBe("explore");
    expect(areaForPath("/")).toBe("home");
  });

  it("keeps Follow out of the areas, since no area tab leads to it", () => {
    expect(areaForPath("/follow")).toBe("follow");
    expect(areaForPath("/newsletter/confirm/a-token")).toBe("home");
  });

  it("prefers the most specific admin area", () => {
    expect(areaForPath("/admin/analytics/server")).toBe("analytics");
    expect(areaForPath("/admin/settings/appearance")).toBe("settings");
    expect(areaForPath("/admin/edit/x")).toBe("library");
  });

  it("does not treat a lookalike prefix as the area", () => {
    expect(areaForPath("/writingdesk")).toBe("home");
  });
});

describe("areaProgress", () => {
  it("counts reads per area and finished series", () => {
    const progress = areaProgress(summary, new Set(["a", "b", "w1"]));
    expect(progress.writing).toEqual({ small: "2/4", detail: "2 of 4 read" });
    expect(progress.series).toEqual({ small: "1/2", detail: "1 of 2 finished" });
    expect(progress.wiki).toEqual({ small: "1", detail: "1 of 2 pages read" });
  });

  it("shows empty progress for an empty site rather than dividing by zero", () => {
    const empty = areaProgress({ writing: [], series: [], wiki: [], published: [], new_this_week: 0, topics: 0 }, new Set());
    expect(empty.writing).toEqual({ small: "0/0", detail: "0 of 0 read" });
    expect(empty.wiki.small).toBe("");
  });
});

describe("parseNavigation", () => {
  it("falls back to the defaults when an area is missing", () => {
    const parsed = parseNavigation({ areas: [{ area: "writing", enabled: false, label: "" }] });
    expect(parsed.areas).toEqual(defaultNavigation().areas);
  });

  it("keeps a complete, reordered area list and known widget flags", () => {
    const areas = [
      { area: "wiki", enabled: true, label: "Notes" },
      { area: "writing", enabled: true, label: "" },
      { area: "series", enabled: false, label: "" },
      { area: "explore", enabled: true, label: "" },
    ];
    const parsed = parseNavigation({ areas, widgets: { clock: true, bogus: true } });
    expect(parsed.areas.map((a) => a.area)).toEqual(["wiki", "writing", "series", "explore"]);
    expect(parsed.areas[2].enabled).toBe(false);
    expect(parsed.widgets.clock).toBe(true);
    expect(parsed.widgets).not.toHaveProperty("bogus");
  });
});

describe("tabs", () => {
  it("marks the longest matching tab, and the home tab only on the home page", () => {
    const tabs = tabsFor("settings", null);
    expect(activeTab(tabs, "/admin/settings/appearance")?.label).toBe("Appearance");
    expect(activeTab(tabsFor("home", null), "/writing")).toBeUndefined();
  });

  it("lights no Library tab on an admin page that has none of its own", () => {
    const tabs = tabsFor("library", null);
    expect(activeTab(tabs, "/admin")?.label).toBe("Everything");
    expect(activeTab(tabs, "/admin/assistant")).toBeUndefined();
  });

  it("makes the first in-page tab current on the page its anchors live on", () => {
    expect(activeTab(tabsFor("home", null), "/")?.label).toBe("Featured");
  });

  it("shows counts only once the summary has loaded", () => {
    expect(tabsFor("writing", null)[0].count).toBeUndefined();
    expect(tabsFor("writing", summary)[0].count).toBe(4);
  });
});

describe("document routes", () => {
  it("knows which routes are a single readable document", () => {
    expect(readableSlug("/writing/a")).toBe("a");
    expect(readableSlug("/wiki/book/page")).toBe("page");
    expect(readableSlug("/wiki/book")).toBe("book");
    expect(readableSlug("/writing")).toBeNull();
  });

  it("links a wiki book page to its editor but not a series page", () => {
    expect(editHref("/wiki/book")).toBe("/admin/edit/book");
    expect(editHref("/series/db")).toBeNull();
    expect(editHref("/topics/rust")).toBe("/admin/settings/topics");
    expect(editHref("/topics")).toBeNull();
  });
});

describe("isSeriesPrintPath", () => {
  it("matches a series' print view and nothing else under /series", () => {
    expect(isSeriesPrintPath("/series/lock-free/print")).toBe(true);
    expect(isSeriesPrintPath("/series/lock-free")).toBe(false);
    expect(isSeriesPrintPath("/series/print")).toBe(false);
  });
});

describe("seriesNeighbours", () => {
  it("names the parts either side, with none past the ends", () => {
    expect(seriesNeighbours(summary, "a")).toEqual({ name: "db", previous: null, next: "b" });
    expect(seriesNeighbours(summary, "b")).toEqual({ name: "db", previous: "a", next: null });
  });

  it("is null for a post in no series", () => {
    expect(seriesNeighbours(summary, "d")).toBeNull();
  });
});

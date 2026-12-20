import { describe, expect, it } from "vitest";
import { DEFAULT_HOME_LAYOUT, latestView, visibleSections, type HomeLayout } from "./homeLayout";

describe("visibleSections", () => {
  it("is the page as it was, in order, for the default layout", () => {
    expect(visibleSections(DEFAULT_HOME_LAYOUT)).toEqual(["hero", "latest", "most-read", "series", "topics", "month"]);
  });

  it("leaves out hidden sections and keeps the owner's order", () => {
    const layout: HomeLayout = {
      sections: [
        { key: "hero", on: true },
        { key: "series", on: true },
        { key: "latest", on: false, style: "list" },
        { key: "most-read", on: true },
        { key: "topics", on: false },
        { key: "month", on: true },
      ],
    };
    expect(visibleSections(layout)).toEqual(["hero", "series", "most-read", "month"]);
  });

  it("never drops the hero, even from a layout stored with it off", () => {
    const layout: HomeLayout = { sections: [{ key: "hero", on: false }, { key: "latest", on: true }] };
    expect(visibleSections(layout)).toEqual(["hero", "latest"]);
  });
});

describe("latestView", () => {
  it("starts readers in the grid unless the owner picked the list", () => {
    expect(latestView(DEFAULT_HOME_LAYOUT)).toBe("grid");
    expect(latestView({ sections: [{ key: "latest", on: true, style: "list" }] })).toBe("list");
  });
});

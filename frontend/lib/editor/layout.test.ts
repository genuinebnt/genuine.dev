import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT, isZen, layoutReducer, openingLayout, parseLayout } from "./layout";

describe("layoutReducer", () => {
  it("closes the left panel when its open activity is picked again", () => {
    const next = layoutReducer({ ...DEFAULT_LAYOUT, left: "outline" }, { type: "activity", panel: "outline" });
    expect(next.leftOpen).toBe(false);
  });

  it("switches panels without closing when another activity is picked", () => {
    const next = layoutReducer(DEFAULT_LAYOUT, { type: "activity", panel: "find" });
    expect(next).toMatchObject({ leftOpen: true, left: "find" });
  });

  it("reopens a closed left panel on the picked activity", () => {
    const closed = { ...DEFAULT_LAYOUT, leftOpen: false, left: "files" as const };
    expect(layoutReducer(closed, { type: "activity", panel: "files" })).toMatchObject({ leftOpen: true, left: "files" });
  });

  it("zen closes both panels and leaving it opens both", () => {
    const zen = layoutReducer(DEFAULT_LAYOUT, { type: "toggleZen" });
    expect(isZen(zen)).toBe(true);
    const back = layoutReducer({ ...zen }, { type: "toggleZen" });
    expect(back).toMatchObject({ leftOpen: true, rightOpen: true });
  });

  it("closePanels shuts both panels and keeps which views they were on", () => {
    const next = layoutReducer({ ...DEFAULT_LAYOUT, left: "find", right: "ai" }, { type: "closePanels" });
    expect(next).toMatchObject({ leftOpen: false, rightOpen: false, left: "find", right: "ai" });
  });

  it("zen from one open panel closes it rather than opening the other", () => {
    const onlyLeft = { ...DEFAULT_LAYOUT, rightOpen: false };
    expect(isZen(layoutReducer(onlyLeft, { type: "toggleZen" }))).toBe(true);
  });
});

describe("parseLayout", () => {
  it("falls back per field on unknown values", () => {
    const layout = parseLayout(JSON.stringify({ view: "markdown", left: "nope", rightOpen: "yes" }));
    expect(layout).toEqual({ ...DEFAULT_LAYOUT, view: "markdown" });
  });

  it("returns the default for unreadable storage", () => {
    expect(parseLayout("{")).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout("null")).toEqual(DEFAULT_LAYOUT);
  });
});

describe("openingLayout", () => {
  it("closes both panels on a narrow screen but keeps the chosen panel and tab", () => {
    const stored = { ...DEFAULT_LAYOUT, left: "outline" as const, right: "checks" as const };
    expect(openingLayout(stored, true)).toEqual({ ...stored, leftOpen: false, rightOpen: false });
    expect(openingLayout(stored, false)).toBe(stored);
  });
});

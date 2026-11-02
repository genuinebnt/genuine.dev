import { describe, expect, it } from "vitest";
import { importLocalSavedViews, parseSavedViews, withSavedView, SAVED_VIEWS_LIMIT, type SavedView } from "./savedViews";

const view = (name: string): SavedView => ({ name, status: "draft", query: "", sort: "updated" });

describe("parseSavedViews", () => {
  it("keeps valid entries and drops malformed ones", () => {
    const raw = JSON.stringify([view("Drafts"), { name: "", status: "draft", query: "", sort: "updated" }, { name: "x", status: "bogus", query: "", sort: "title" }]);
    expect(parseSavedViews(raw).map((v) => v.name)).toEqual(["Drafts"]);
  });
  it("returns nothing for corrupt storage", () => {
    expect(parseSavedViews("{not json")).toEqual([]);
    expect(parseSavedViews(null)).toEqual([]);
  });
});

describe("withSavedView", () => {
  it("replaces a view with the same name regardless of case", () => {
    const next = withSavedView([view("Drafts")], { ...view("drafts"), status: "published" });
    expect(next).toHaveLength(1);
    expect(next[0].status).toBe("published");
  });
  it("drops the oldest when over the limit", () => {
    let views: SavedView[] = [];
    for (let i = 0; i <= SAVED_VIEWS_LIMIT; i++) views = withSavedView(views, view(`v${i}`));
    expect(views).toHaveLength(SAVED_VIEWS_LIMIT);
    expect(views[0].name).toBe("v1");
  });
});

describe("importLocalSavedViews", () => {
  it("saves each stored view oldest first and reports success", async () => {
    const saved: string[] = [];
    const done = await importLocalSavedViews(JSON.stringify([view("A"), view("B")]), async (v) => void saved.push(v.name));
    expect(saved).toEqual(["A", "B"]);
    expect(done).toBe(true);
  });
  it("reports failure when the server refuses, so the local copy is kept", async () => {
    const done = await importLocalSavedViews(JSON.stringify([view("A")]), async () => {
      throw new Error("offline");
    });
    expect(done).toBe(false);
  });
});

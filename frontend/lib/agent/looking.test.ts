import { describe, expect, it } from "vitest";
import { lookingAt, openOn, selectionDetail } from "./looking";

describe("what the Library selection tells the assistant", () => {
  it("says nothing when nothing is selected and names one post by its title", () => {
    expect(selectionDetail([])).toBe("");
    expect(selectionDetail(["Paging"])).toBe("“Paging” selected");
  });

  it("gives the count with the first three titles and how many more", () => {
    expect(selectionDetail(["A post", "B post"])).toBe("2 selected: “A post”, “B post”");
    expect(selectionDetail(["a", "b", "c", "d", "e"])).toBe("5 selected: “a”, “b”, “c” and 2 more");
  });

  it("rides on the chip after the page's own place", () => {
    const looking = lookingAt("/admin", "Library", selectionDetail(["Paging"]));
    expect(looking.label.endsWith("· “Paging” selected")).toBe(true);
    expect(looking.sentence).toContain("“Paging” selected");
  });
});

describe("the post or series whose notes are recalled", () => {
  it("is read from the address of a public post, wiki page or series, and nothing else", () => {
    expect(openOn("/writing/wal")).toEqual({ document: "wal" });
    expect(openOn("/wiki/book/page")).toEqual({ document: "page" });
    expect(openOn("/series/storage")).toEqual({ series: "storage" });
    expect(openOn("/series")).toBeUndefined();
    expect(openOn("/admin/edit/wal")).toBeUndefined();
  });
});

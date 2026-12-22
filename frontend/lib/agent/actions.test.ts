import { describe, expect, it } from "vitest";
import { actionsFor } from "./actions";
import { lookingAt, pageKind } from "./looking";

describe("actionsFor", () => {
  it("offers the Library its own actions first and the shared ones after", () => {
    const labels = actionsFor("/admin").map((action) => action.label);
    expect(labels.slice(0, 3)).toEqual(["Find stale posts", "Check all links", "Plan next week"]);
    expect(labels).toContain("What changed in analytics this week");
  });

  it("gives an editor page actions about the open draft", () => {
    expect(actionsFor("/admin/edit/my-post").map((action) => action.id)).toContain("summarise");
  });

  it("offers a post the owner is reading questions about that post", () => {
    expect(actionsFor("/writing/wal").map((action) => action.id)).toEqual(["summarise-read", "check-claims", "like-this", "analytics-week"]);
  });

  it("lists an action once even when a page and the shared list both have it", () => {
    const ids = actionsFor("/admin/analytics").map((action) => action.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("lookingAt", () => {
  it("says the area, then the page's own title, then what the page adds", () => {
    expect(lookingAt("/admin", undefined, "").label).toBe("Library");
    expect(lookingAt("/admin", "Posts", "1 selected").label).toBe("Library · Posts · 1 selected");
  });

  it("names the public page and gives its address, outside the admin", () => {
    const looking = lookingAt("/writing/wal", "Writing a log", "");
    expect(looking.label).toBe("Articles · Writing a log");
    expect(looking.sentence).toContain("/writing/wal");
    expect(lookingAt("/", undefined, "").label).toBe("Home");
  });

  it("names the draft being edited from the address", () => {
    expect(lookingAt("/admin/edit/wal%20notes", "x", "").label).toBe("Editing wal notes");
    expect(pageKind("/admin/edit/wal")).toBe("editor");
  });
});

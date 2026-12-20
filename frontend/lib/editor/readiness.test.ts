import { describe, expect, it } from "vitest";
import { missingBeforePublish } from "./readiness";

const ready = { kind: "post", summary: "One line.", topic: "rust", tagCount: 2, coverImage: null, coverAlt: "" };

describe("missingBeforePublish", () => {
  it("lists nothing for a complete post", () => {
    expect(missingBeforePublish(ready)).toEqual([]);
  });

  it("asks for alt text only once there is a cover", () => {
    expect(missingBeforePublish(ready).map((m) => m.id)).not.toContain("cover-alt");
    expect(missingBeforePublish({ ...ready, coverImage: "/c.png" }).map((m) => m.id)).toEqual(["cover-alt"]);
    expect(missingBeforePublish({ ...ready, coverImage: "/c.png", coverAlt: "A queue" })).toEqual([]);
  });

  it("needs a topic and tags for posts but not for wiki pages", () => {
    const bare = { ...ready, topic: "", tagCount: 0 };
    expect(missingBeforePublish(bare).map((m) => m.id)).toEqual(["topic", "tags"]);
    expect(missingBeforePublish({ ...bare, kind: "wiki" })).toEqual([]);
  });

  it("keeps the order the tab lists them in", () => {
    const all = missingBeforePublish({ kind: "post", summary: " ", topic: "", tagCount: 0, coverImage: "/c.png", coverAlt: "" });
    expect(all.map((m) => m.id)).toEqual(["cover-alt", "summary", "topic", "tags"]);
  });
});

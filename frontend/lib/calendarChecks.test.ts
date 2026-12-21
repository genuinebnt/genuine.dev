import { describe, expect, it } from "vitest";
import type { EditDoc } from "./admin/types";
import { listMissing, missingOfDoc } from "./calendarChecks";

const doc = (over: Partial<EditDoc> = {}): EditDoc => ({
  slug: "a", kind: "post", title: "A", summary: "S", status: "scheduled", scheduled_at: null, body_markdown: "", cover_image: null, series: null, metadata: { topic: "rust", tags: ["x"] }, featured: false, ...over,
});

describe("what a scheduled post still lacks", () => {
  it("is nothing for a complete post", () => {
    expect(missingOfDoc(doc())).toEqual([]);
  });

  it("names the summary, topic and tags that are empty", () => {
    const missing = missingOfDoc(doc({ summary: "", metadata: { tags: [" "] } }));
    expect(missing.map((item) => item.id)).toEqual(["summary", "topic", "tags"]);
    expect(listMissing(missing)).toBe("Summary, Topic and Tags");
  });

  it("asks for alt text once there is a cover", () => {
    expect(missingOfDoc(doc({ cover_image: "/x.png" })).map((item) => item.id)).toEqual(["cover-alt"]);
  });
});

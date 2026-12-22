import { describe, expect, it } from "vitest";
import { fieldsFromDoc } from "./formState";
import { differsFrom, fieldsInCopy, localCopy } from "./localCopy";

const opened = fieldsFromDoc({
  slug: "queues",
  kind: "post",
  title: "Queues",
  summary: null,
  status: "published",
  scheduled_at: null,
  body_markdown: "Words.",
  cover_image: null,
  series: null,
  metadata: { tags: ["rust"] },
  featured: false,
});

describe("localCopy", () => {
  it("keeps the tags, cover, topic and series chosen, and puts them back", () => {
    const changed = { ...opened, tags: "rust, async", topic: "systems", coverImage: "/uploads/a.png", seriesName: "Concurrency", seriesPart: "2" };
    const copy = localCopy(changed, "Words.", 1);
    expect(differsFrom(copy, opened, "Words.")).toBe(true);
    expect({ ...opened, ...fieldsInCopy(copy) }).toEqual(changed);
  });

  it("offers nothing when the copy says what the document says", () => {
    expect(differsFrom(localCopy(opened, "Words.", 1), opened, "Words.")).toBe(false);
  });

  it("leaves the fields an older copy did not keep as the document has them", () => {
    const older = { title: "Queues, drafted", slug: "queues", summary: "", body: "Words.", savedAt: 1 };
    expect({ ...opened, ...fieldsInCopy(older) }).toEqual({ ...opened, title: "Queues, drafted" });
    expect(differsFrom(older, opened, "Words.")).toBe(true);
  });
});

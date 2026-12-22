import { describe, expect, it } from "vitest";
import type { SeriesRecord } from "../series";
import { newDocument } from "./newDocument";
import { DEFAULT_WRITING_DEFAULTS } from "../writingDefaults";

const lockFree: SeriesRecord = {
  slug: "lock-free",
  name: "Lock-free data structures",
  description: "",
  status: "in_progress",
  planned_parts: [],
  outcomes: [],
  completion: "",
  parts: [1, 2, 3].map((part) => ({ slug: `p${part}`, title: `Part ${part}`, summary: null, part, label: null, reading_min: 5, status: "published", date: null, topic: "rust", tags: [] })),
};

describe("newDocument", () => {
  it("starts the next part of a series at the part after its last, in the series' topic", () => {
    const doc = newDocument({ series: "lock-free", template: null, body: null }, [lockFree]);
    expect(doc.series).toEqual({ slug: "lock-free", name: "Lock-free data structures", part: 4, label: null });
    expect(doc.metadata.topic).toBe("rust");
  });

  it("starts blank when the series named is not there", () => {
    const doc = newDocument({ series: "gone", template: null, body: null }, [lockFree]);
    expect(doc.series).toBeNull();
    expect(doc.body_markdown).toBe("");
  });

  it("fills a bug-bounty write-up with its sections and tag", () => {
    const doc = newDocument({ series: null, template: "bug-bounty", body: null }, []);
    expect(doc.body_markdown).toContain("## Reproduction");
    expect(doc.metadata.tags).toEqual(["bug-bounty"]);
  });

  it("keeps a due date from the Calendar and ignores one that is not a date", () => {
    expect(newDocument({ series: null, template: null, body: null, due: "2026-12-29" }, []).metadata.due).toBe("2026-12-29");
    expect(newDocument({ series: null, template: null, body: null, due: "soon" }, []).metadata.due).toBeUndefined();
  });

  it("uses a drafted body as the document's text", () => {
    expect(newDocument({ series: null, template: null, body: "## Draft" }, []).body_markdown).toBe("## Draft");
  });

  it("is an imported draft when the drafted body may hold someone else's words", () => {
    expect(newDocument({ series: null, template: null, body: "## Draft", outside: true }, []).metadata.imported).toBe(true);
    expect(newDocument({ series: null, template: null, body: "## Draft", outside: false }, []).metadata.imported).toBeUndefined();
  });

  it("starts in the owner's default topic with their template, unless a series part sets its own topic", () => {
    const defaults = { ...DEFAULT_WRITING_DEFAULTS, default_topic: "security", new_post_template: "## Context\n" };
    const blank = newDocument({ series: null, template: null, body: null }, [], defaults);
    expect(blank.metadata.topic).toBe("security");
    expect(blank.body_markdown).toBe("## Context\n");
    expect(newDocument({ series: "lock-free", template: null, body: null }, [lockFree], defaults).metadata.topic).toBe("rust");
  });

  it("lets a drafted body replace the template", () => {
    const defaults = { ...DEFAULT_WRITING_DEFAULTS, new_post_template: "## Context\n" };
    expect(newDocument({ series: null, template: null, body: "notes" }, [], defaults).body_markdown).toBe("notes");
  });
});

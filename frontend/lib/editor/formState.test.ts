import { describe, expect, it } from "vitest";
import type { EditDoc } from "../admin/types";
import {
  BLANK_DOC,
  buildDocMetadata,
  buildDocMetadataForPublish,
  fieldsFromDoc,
  isEditorDirty,
  seriesFromFields,
} from "./formState";

const BASE: EditDoc = {
  slug: "my-post",
  kind: "post",
  title: "My Post",
  summary: "Summary",
  status: "draft",
  body_markdown: "Body",
  cover_image: null,
  series: null,
  metadata: {
    topic: "rust",
    tags: ["rust"],
    scheduled_for: "2026-08-01T09:00:00.000Z",
  },
};

describe("fieldsFromDoc", () => {
  it("maps metadata into editor field strings", () => {
    const fields = fieldsFromDoc(BASE);
    expect(fields.tags).toBe("rust");
    expect(fields.topic).toBe("rust");
    expect(fields.scheduleAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});

describe("isEditorDirty", () => {
  it("is clean when all fields match the loaded document", () => {
    expect(isEditorDirty(BASE, fieldsFromDoc(BASE))).toBe(false);
  });

  it("detects metadata-only edits", () => {
    const fields = fieldsFromDoc(BASE);
    expect(isEditorDirty(BASE, { ...fields, topic: "go" })).toBe(true);
    expect(isEditorDirty(BASE, { ...fields, tags: "rust, new-tag" })).toBe(true);
    expect(isEditorDirty(BASE, { ...fields, scheduleAt: "2026-09-01T10:00" })).toBe(true);
  });

  it("detects body and status changes", () => {
    const fields = fieldsFromDoc(BASE);
    expect(isEditorDirty(BASE, { ...fields, body: "Changed" })).toBe(true);
    expect(isEditorDirty(BASE, { ...fields, status: "published" })).toBe(true);
  });
});

describe("seriesFromFields", () => {
  it("leaves any series when the name is blank and clamps the part to at least 1", () => {
    expect(seriesFromFields({ seriesName: "  ", seriesPart: "3" })).toBeNull();
    expect(seriesFromFields({ seriesName: " Parsers ", seriesPart: "0" })).toEqual({ name: "Parsers", part: 1 });
    expect(seriesFromFields({ seriesName: "Parsers", seriesPart: "4.7" })).toEqual({ name: "Parsers", part: 4 });
  });
});

describe("buildDocMetadata", () => {
  it("omits empty optional keys instead of storing blanks", () => {
    const md = buildDocMetadata(BASE.metadata, {
      featured: false,
      topic: "",
      wikiBook: "",
      wikiParent: "",
      ctfEvent: "",
      ctfCategory: "",
      ctfDifficulty: "",
      ctfPlatform: "",
      ctfPoints: "",
      tags: "",
      tech: "",
      kind: "post",
      scheduleAt: "",
      coverAlt: "",
      metaDescription: "",
      ogImage: "",
      canonical: "",
      noindex: false,
    });
    expect(md.topic).toBeUndefined();
    expect(md.tags).toBeUndefined();
    expect(md.scheduled_for).toBeUndefined();
  });

  it("keeps tech on projects only", () => {
    const md = buildDocMetadata({}, {
      featured: false,
      topic: "",
      wikiBook: "",
      wikiParent: "",
      ctfEvent: "",
      ctfCategory: "",
      ctfDifficulty: "",
      ctfPlatform: "",
      ctfPoints: "",
      tags: "api",
      tech: "rust, axum",
      kind: "project",
      scheduleAt: "",
      coverAlt: "",
      metaDescription: "",
      ogImage: "",
      canonical: "",
      noindex: false,
    });
    expect(md.tech).toEqual(["rust", "axum"]);
  });
});

describe("buildDocMetadataForPublish", () => {
  const fieldSlice = {
    featured: false,
    topic: "rust",
    seriesName: "",
    seriesPart: "1",
    wikiBook: "",
    wikiParent: "",
    ctfEvent: "",
    ctfCategory: "",
    ctfDifficulty: "",
    ctfPlatform: "",
    ctfPoints: "",
    tags: "rust",
    tech: "",
    kind: "post" as const,
    scheduleAt: "2026-08-01T09:00",
    coverAlt: "",
    metaDescription: "",
    ogImage: "",
    canonical: "",
    noindex: false,
  };

  it("clears schedule when publishing now", () => {
    const md = buildDocMetadataForPublish(
      { scheduled_for: "2026-08-01T09:00:00.000Z" },
      fieldSlice,
      "now",
      "",
    );
    expect(md.scheduled_for).toBeUndefined();
    expect(md.topic).toBe("rust");
  });

  it("writes schedule date when publishing later", () => {
    const md = buildDocMetadataForPublish({}, fieldSlice, "schedule", "2026-09-15T08:00");
    expect(md.scheduled_for).toBe(new Date("2026-09-15T08:00").toISOString());
  });
});

describe("BLANK_DOC", () => {
  it("starts new editor sessions from a consistent empty shape", () => {
    expect(fieldsFromDoc(BLANK_DOC)).toMatchObject({
      title: "",
      slug: "",
      status: "draft",
      scheduleAt: "",
    });
  });
});

describe("ctf metadata", () => {
  const blank = {
      featured: false,
      topic: "",
      wikiBook: "",
      wikiParent: "",
      ctfEvent: "",
      ctfCategory: "",
      ctfDifficulty: "",
      ctfPlatform: "",
      ctfPoints: "",
      tags: "",
      tech: "",
      kind: "post",
      scheduleAt: "",
      coverAlt: "",
      metaDescription: "",
      ogImage: "",
      canonical: "",
      noindex: false,
  };

  it("stores a ctf block only when event and category are both present", () => {
    const complete = buildDocMetadata({}, { ...blank, ctfEvent: "picoCTF 2026", ctfCategory: "pwn" });
    expect(complete.ctf).toEqual({ event: "picoCTF 2026", category: "pwn" });

    const halfFilled = buildDocMetadata({}, { ...blank, ctfEvent: "picoCTF 2026" });
    expect(halfFilled.ctf).toBeUndefined();
  });

  it("drops a ctf block when the fields are cleared", () => {
    const existing = { ctf: { event: "old", category: "web" } };
    expect(buildDocMetadata(existing, blank).ctf).toBeUndefined();
  });

  it("omits points when the field is blank rather than storing NaN", () => {
    const md = buildDocMetadata({}, { ...blank, ctfEvent: "e", ctfCategory: "web", ctfPoints: "" });
    expect(md.ctf).toEqual({ event: "e", category: "web" });
  });

  it("keeps numeric points and the difficulty rung", () => {
    const md = buildDocMetadata({}, {
      ...blank, ctfEvent: "e", ctfCategory: "web", ctfPoints: "500", ctfDifficulty: "hard",
    });
    expect(md.ctf).toEqual({ event: "e", category: "web", points: 500, difficulty: "hard" });
  });
});

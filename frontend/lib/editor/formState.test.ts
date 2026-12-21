import { describe, expect, it } from "vitest";
import type { EditDoc } from "../admin/types";
import {
  parseWordGoal,
  BLANK_DOC,
  buildDocMetadata,
  fieldsFromDoc,
  seriesFromFields,
} from "./formState";

const BASE: EditDoc = {
  slug: "my-post",
  kind: "post",
  title: "My Post",
  summary: "Summary",
  status: "scheduled",
  scheduled_at: "2026-08-01T09:00:00.000Z",
  body_markdown: "Body",
  cover_image: null,
  series: null,
  featured: false,
  metadata: {
    topic: "rust",
    tags: ["rust"],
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

describe("seriesFromFields", () => {
  it("leaves any series when the name is blank and clamps the part to at least 1", () => {
    expect(seriesFromFields({ seriesName: "  ", seriesPart: "3", seriesLabel: "" })).toBeNull();
    expect(seriesFromFields({ seriesName: " Parsers ", seriesPart: "0", seriesLabel: "" })).toEqual({
      name: "Parsers",
      part: 1,
      label: null,
    });
    expect(seriesFromFields({ seriesName: "Parsers", seriesPart: "4.7", seriesLabel: " pratt " })).toEqual({
      name: "Parsers",
      part: 4,
      label: "pratt",
    });
  });
});

describe("buildDocMetadata", () => {
  it("omits empty optional keys instead of storing blanks", () => {
    const md = buildDocMetadata(BASE.metadata, {
      topic: "",
      glyph: "",
      cover: null,
      wordGoal: "", readFirst: "", level: "", maturity: "", due: "", postKind: "", promise: "",
      wikiBook: "",
      wikiParent: "",
      ctfEvent: "",
      ctfCategory: "",
      ctfDifficulty: "",
      ctfPlatform: "",
      ctfPoints: "",
      tags: "",
      kind: "post",
      coverAlt: "", coverFocus: null,
      metaDescription: "",
      ogImage: "", ogTitle: "",
      canonical: "",
      noindex: false,
      emailSubscribers: true,
      references: [],
    });
    expect(md.topic).toBeUndefined();
    expect(md.tags).toBeUndefined();
  });

});

describe("email subscribers", () => {
  it("stores notify: false only when the switch is off, and reads a missing key as on", () => {
    const off = buildDocMetadata({}, { ...fieldsFromDoc(BASE), emailSubscribers: false });
    expect(off.notify).toBe(false);
    const on = buildDocMetadata({ notify: false }, { ...fieldsFromDoc(BASE), emailSubscribers: true });
    expect(on.notify).toBeUndefined();
    expect(fieldsFromDoc(BASE).emailSubscribers).toBe(true);
  });
});

describe("references", () => {
  const stored = [{ kind: "paper", title: "Hazard Pointers", url: "https://example.com/hp", author: "Michael" }];

  it("reads the stored list into editable rows and writes the same list back", () => {
    const fields = fieldsFromDoc({ ...BASE, metadata: { references: stored } });
    expect(fields.references).toMatchObject([{ kind: "paper", title: "Hazard Pointers", author: "Michael", note: "" }]);
    expect(buildDocMetadata({ references: stored }, fields).references).toEqual(stored);
  });

  it("removes the key when no complete row is left", () => {
    const fields = { ...fieldsFromDoc({ ...BASE, metadata: { references: stored } }), references: [] };
    expect("references" in buildDocMetadata({ references: stored }, fields)).toBe(false);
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

describe("cover metadata", () => {
  const fields = { ...{ topic: "", glyph: "", cover: null, wordGoal: "", readFirst: "", level: "", maturity: "", due: "", postKind: "", promise: "", wikiBook: "", wikiParent: "", ctfEvent: "", ctfCategory: "", ctfDifficulty: "", ctfPlatform: "", ctfPoints: "", tags: "", kind: "post", coverAlt: "", coverFocus: null, metaDescription: "", ogImage: "", ogTitle: "", canonical: "", noindex: false, emailSubscribers: true, references: [] } };

  it("stores only the motif and seed of a chosen cover", () => {
    const md = buildDocMetadata({}, { ...fields, cover: { motif: "sec-rop", seed: 7 } });
    expect(md.cover).toEqual({ motif: "sec-rop", seed: 7 });
  });

  it("drops the stored cover when the author goes back to the topic's animation", () => {
    expect(buildDocMetadata({ cover: { motif: "sec-rop", seed: 7 } }, fields).cover).toBeUndefined();
  });
});

describe("due date metadata", () => {
  const fields = { ...{ topic: "", glyph: "", cover: null, wordGoal: "", readFirst: "", level: "", maturity: "", due: "", postKind: "", promise: "", wikiBook: "", wikiParent: "", ctfEvent: "", ctfCategory: "", ctfDifficulty: "", ctfPlatform: "", ctfPoints: "", tags: "", kind: "post", coverAlt: "", coverFocus: null, metaDescription: "", ogImage: "", ogTitle: "", canonical: "", noindex: false, emailSubscribers: true, references: [] } };

  it("stores the Calendar's due date and keeps it when the field is unchanged", () => {
    expect(buildDocMetadata({}, { ...fields, due: "2026-12-29" }).due).toBe("2026-12-29");
  });

  it("drops the stored due date when it is cleared", () => {
    expect(buildDocMetadata({ due: "2026-12-29" }, fields).due).toBeUndefined();
  });
});

describe("cover focal point metadata", () => {
  const fields = { ...{ topic: "", glyph: "", cover: null, wordGoal: "", readFirst: "", level: "", maturity: "", due: "", postKind: "", promise: "", wikiBook: "", wikiParent: "", ctfEvent: "", ctfCategory: "", ctfDifficulty: "", ctfPlatform: "", ctfPoints: "", tags: "", kind: "post", coverAlt: "", coverFocus: null, metaDescription: "", ogImage: "", ogTitle: "", canonical: "", noindex: false, emailSubscribers: true, references: [] } };

  it("round-trips the point through metadata", () => {
    const md = buildDocMetadata({}, { ...fields, coverFocus: { x: 62, y: 42 } });
    expect(fieldsFromDoc({ ...BASE, metadata: md }).coverFocus).toEqual({ x: 62, y: 42 });
  });

  it("drops the stored point when the author clears it", () => {
    expect(buildDocMetadata({ coverFocus: { x: 62, y: 42 } }, fields).coverFocus).toBeUndefined();
  });
});

describe("ctf metadata", () => {
  const blank = {
      featured: false,
      topic: "",
      glyph: "",
      cover: null,
      wordGoal: "", readFirst: "", level: "", maturity: "", due: "", postKind: "", promise: "",
      wikiBook: "",
      wikiParent: "",
      ctfEvent: "",
      ctfCategory: "",
      ctfDifficulty: "",
      ctfPlatform: "",
      ctfPoints: "",
      tags: "",
      kind: "post",
      scheduleAt: "",
      coverAlt: "", coverFocus: null,
      metaDescription: "",
      ogImage: "", ogTitle: "",
      canonical: "",
      noindex: false,
      emailSubscribers: true,
      references: [],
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

describe("parseWordGoal", () => {
  it("accepts a whole number of words and rejects empty, zero and junk", () => {
    expect(parseWordGoal("1500")).toBe(1500);
    expect(parseWordGoal("")).toBeNull();
    expect(parseWordGoal("0")).toBeNull();
    expect(parseWordGoal("-3")).toBeNull();
    expect(parseWordGoal("abc")).toBeNull();
  });
});

describe("share title in metadata.social", () => {
  const fields = { topic: "", glyph: "", cover: null, wordGoal: "", readFirst: "", level: "", maturity: "", due: "", postKind: "", promise: "", wikiBook: "", wikiParent: "", ctfEvent: "", ctfCategory: "", ctfDifficulty: "", ctfPlatform: "", ctfPoints: "", tags: "", kind: "post", coverAlt: "", coverFocus: null, metaDescription: "", ogImage: "", ogTitle: "", canonical: "", noindex: false, emailSubscribers: true, references: [] };

  it("keeps the layout and quote the Social card tool set while changing the title", () => {
    const md = buildDocMetadata({ social: { layout: "quote", quote: "A line" } }, { ...fields, ogTitle: " A shorter title " });
    expect(md.social).toEqual({ layout: "quote", quote: "A line", title: "A shorter title" });
  });

  it("drops a card that is left holding only the default layout", () => {
    expect(buildDocMetadata({ social: { layout: "title", title: "Old" } }, fields).social).toBeUndefined();
  });

  it("keeps a quote card when only the title is cleared", () => {
    expect(buildDocMetadata({ social: { layout: "quote", quote: "A line", title: "Old" } }, fields).social).toEqual({ layout: "quote", quote: "A line" });
  });
});

describe("the post kind and promise 'Start a post' keeps in the draft's metadata", () => {
  const fields = { topic: "", glyph: "", cover: null, wordGoal: "", readFirst: "", level: "", maturity: "", due: "", postKind: "", promise: "", wikiBook: "", wikiParent: "", ctfEvent: "", ctfCategory: "", ctfDifficulty: "", ctfPlatform: "", ctfPoints: "", tags: "", kind: "post", coverAlt: "", coverFocus: null, metaDescription: "", ogImage: "", ogTitle: "", canonical: "", noindex: false, emailSubscribers: true, references: [] };

  it("stores both when set, trimming the promise, and drops them when cleared", () => {
    const stored = buildDocMetadata({}, { ...fields, postKind: "post-mortem", promise: "  fix the leak  " });
    expect([stored.postKind, stored.promise]).toEqual(["post-mortem", "fix the leak"]);
    const cleared = buildDocMetadata(stored, fields);
    expect([cleared.postKind, cleared.promise]).toEqual([undefined, undefined]);
  });
});

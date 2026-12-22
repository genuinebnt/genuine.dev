import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { placePhraseLinks, unlinkedMentions } from "./linkSuggestions";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { content: "inline*", group: "block" },
    heading: { content: "inline*", group: "block" },
    codeBlock: { content: "text*", group: "block", marks: "" },
    text: { group: "inline" },
  },
  marks: { wikilink: { attrs: { target: {} } }, link: { attrs: { href: {} } } },
});

const p = (...parts: (string | [string, string])[]) =>
  schema.nodes.paragraph.create(
    null,
    parts.map((part) => (typeof part === "string" ? schema.text(part) : schema.text(part[0], [schema.marks.wikilink.create({ target: part[1] })]))),
  );
const doc = (...blocks: ReturnType<typeof p>[]) => schema.nodes.doc.create(null, blocks);

const pages = [
  { slug: "hazard-pointers", title: "Hazard pointers" },
  { slug: "rust", title: "Rust" },
  { slug: "self", title: "This very post" },
];

describe("unlinkedMentions", () => {
  it("finds a page named in plain text, whole words and any case, at the right positions", () => {
    const d = doc(p("Intro."), p("We use hazard pointers to reclaim memory."));
    const [mention] = unlinkedMentions(d, pages, "self");
    expect(mention.slug).toBe("hazard-pointers");
    expect(d.textBetween(mention.from, mention.to)).toBe("hazard pointers");
    expect(mention.block).toBe(2);
  });

  it("skips text that is already linked, short titles, and the document's own title", () => {
    const d = doc(p("See ", ["Hazard pointers", "hazard-pointers"], " and Rust and This very post."));
    expect(unlinkedMentions(d, pages, "self")).toEqual([]);
  });

  it("offers each page once, at its first mention", () => {
    const d = doc(p("Hazard pointers first. Hazard pointers again."));
    expect(unlinkedMentions(d, pages, "self")).toHaveLength(1);
  });

  it("finds a page by the term its title leads with", () => {
    const d = doc(p("Readers keep hazard pointers."));
    expect(unlinkedMentions(d, [{ slug: "hp", title: "Hazard pointers, drawn" }], "self")).toMatchObject([{ slug: "hp", text: "hazard pointers" }]);
  });

  it("does not link a one-word lead, which is too common a word", () => {
    expect(unlinkedMentions(doc(p("Use traits.")), [{ slug: "t", title: "Traits, generics and trait objects" }], "self")).toEqual([]);
  });

  it("does not match inside a longer word", () => {
    const d = doc(p("Hazard pointersish things."));
    expect(unlinkedMentions(d, pages, "self")).toEqual([]);
  });
});

describe("placePhraseLinks", () => {
  const d = doc(p("Readers wait while the writer pauses."), p("We lean on ", ["epoch reclamation", "epochs"], " here and on hazard pointers elsewhere."));

  it("places a phrase in plain prose and drops one the model made up", () => {
    const answer = '[{"phrase":"hazard pointers","slug":"hazard-pointers","why":"explains it"},{"phrase":"quiescent states","slug":"rust"}]';
    const placed = placePhraseLinks(d, answer, pages, "self");
    expect(placed.map((link) => link.slug)).toEqual(["hazard-pointers"]);
    expect(d.textBetween(placed[0].from, placed[0].to)).toBe("hazard pointers");
  });

  it("refuses a slug that is not a known page, the document's own page, text already linked, and a second link to a page", () => {
    const answer = JSON.stringify([
      { phrase: "writer", slug: "nowhere" },
      { phrase: "writer", slug: "self" },
      { phrase: "epoch reclamation", slug: "rust" },
      { phrase: "hazard pointers", slug: "hazard-pointers" },
      { phrase: "Readers", slug: "hazard-pointers" },
    ]);
    const placed = placePhraseLinks(d, answer, pages, "self");
    expect(placed.map((link) => link.text)).toEqual(["hazard pointers"]);
  });

  it("reads an answer wrapped in prose and gives nothing for one that is not an array", () => {
    expect(placePhraseLinks(d, 'Here: [{"phrase":"writer","slug":"rust"}] done', pages, "self")).toHaveLength(1);
    expect(placePhraseLinks(d, "no links come to mind", pages, "self")).toEqual([]);
    expect(placePhraseLinks(d, "[not json]", pages, "self")).toEqual([]);
  });
});

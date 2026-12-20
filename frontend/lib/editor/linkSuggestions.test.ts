import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { unlinkedMentions } from "./linkSuggestions";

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

  it("does not match inside a longer word", () => {
    const d = doc(p("Hazard pointersish things."));
    expect(unlinkedMentions(d, pages, "self")).toEqual([]);
  });
});

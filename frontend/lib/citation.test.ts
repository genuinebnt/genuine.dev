import { describe, expect, it } from "vitest";
import { apa, bibtex, markdownLink, parseCiteChoice } from "./citation";

const post = { title: "Hazard pointers & epochs: a tour", url: "https://example.dev/writing/hazard-pointers", published: "2026-12-16", site: "Genuine's blog" };
const accessed = new Date("2026-12-21T09:00:00Z");

describe("bibtex", () => {
  it("writes an @online entry with the site as a group author and escapes what BibTeX reads as syntax", () => {
    expect(bibtex(post, accessed)).toBe(
      [
        "@online{genuinesblog2026hazard,",
        "  author = {{Genuine's blog}},",
        "  title = {Hazard pointers \\& epochs: a tour},",
        "  year = {2026},",
        "  month = dec,",
        "  url = {https://example.dev/writing/hazard-pointers},",
        "  urldate = {2026-12-21}",
        "}",
      ].join("\n"),
    );
  });

  it("leaves out year and month for an undated post", () => {
    const entry = bibtex({ ...post, published: null }, accessed);
    expect(entry).not.toContain("year");
    expect(entry).toContain("@online{genuinesblog" + "hazard,");
  });
});

describe("apa", () => {
  it("puts the group author, the date and the title before the address", () => {
    expect(apa(post)).toBe("Genuine's blog. (2026, December 16). Hazard pointers & epochs: a tour. https://example.dev/writing/hazard-pointers");
  });

  it("says n.d. for an undated post", () => {
    expect(apa({ ...post, published: null })).toContain("(n.d.)");
  });
});

describe("markdownLink", () => {
  it("escapes brackets in the title so the link still parses", () => {
    expect(markdownLink({ ...post, title: "Arrays [and] slices" })).toBe("[Arrays \\[and\\] slices](https://example.dev/writing/hazard-pointers)");
  });
});

describe("parseCiteChoice", () => {
  it("accepts a known action and nothing else", () => {
    expect(parseCiteChoice("apa")).toBe("apa");
    expect(parseCiteChoice("mla")).toBeNull();
    expect(parseCiteChoice(null)).toBeNull();
  });
});

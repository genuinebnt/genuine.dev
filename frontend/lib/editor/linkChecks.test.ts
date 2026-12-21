import { describe, expect, it } from "vitest";
import { brokenSyntaxIn, ownPath, ownSiteProblem, schemeProblem } from "./linkChecks";

describe("brokenSyntaxIn", () => {
  it.each([
    ["See [the paper] (https://example.com/p) for more.", "Space between the link text and its address"],
    ["See [the paper](https://example.com/my paper.pdf) for more.", "Link address has a space in it"],
    ["Read [the paper](https://example.com/p", "Link is not closed"],
  ])("finds %s", (text, title) => {
    expect(brokenSyntaxIn(text)?.title).toBe(title);
  });

  it.each(["Plain prose with (brackets) and [a note].", "An array a[0](x) in prose is not a link address.", "Done: [ok](https://example.com)"])(
    "leaves %s alone",
    (text) => {
      expect(brokenSyntaxIn(text)).toBeNull();
    },
  );
});

describe("schemeProblem", () => {
  it.each([
    ["www.example.com/page", "Link address has no https://"],
    ["example.com/page", "Link address has no https://"],
    ["htp://example.com", "Link address looks mistyped"],
    ["https:/example.com", "Link address looks mistyped"],
  ])("flags %s", (href, title) => {
    expect(schemeProblem(href)?.title).toBe(title);
  });

  it.each(["https://example.com", "/writing/queue", "#section", "mailto:a@b.co", "tel:123", "?page=2", "page-two"])("accepts %s", (href) => {
    expect(schemeProblem(href)).toBeNull();
  });
});

describe("ownPath", () => {
  it("strips the editor's own origin, the query, the fragment and a trailing slash", () => {
    expect(ownPath("https://site.test/writing/queue/?x=1#top", "https://site.test")).toBe("/writing/queue");
    expect(ownPath("/writing/queue", "https://site.test")).toBe("/writing/queue");
    expect(ownPath("https://other.test/writing/queue", "https://site.test")).toBeNull();
    expect(ownPath("//cdn.test/a.js", "https://site.test")).toBeNull();
  });
});

describe("ownSiteProblem", () => {
  const pages = [
    { path: "/writing/queue", published: true },
    { path: "/writing/next", published: false },
  ];

  it("passes a published page, ignores routes it does not own, and names a missing or draft one", () => {
    expect(ownSiteProblem("/writing/queue", "", pages)).toBeNull();
    expect(ownSiteProblem("/topics/rust", "", pages)).toBeNull();
    expect(ownSiteProblem("https://elsewhere.test/writing/nope", "https://site.test", pages)).toBeNull();
    expect(ownSiteProblem("/writing/nope", "", pages)?.id).toBe("own-missing");
    expect(ownSiteProblem("https://site.test/writing/next", "https://site.test", pages)?.id).toBe("own-draft");
  });
});

import { describe, expect, it } from "vitest";
import { sourcesOf } from "./sources";

const pages = [
  { title: "Writing a lock-free queue from scratch", href: "/writing/lock-free-queue" },
  { title: "ABA problem", href: "/wiki/aba-problem" },
  { title: "Paging", href: "/writing/paging" },
];

describe("the sources of an answer", () => {
  it("lists the pages the answer links to, with their own titles", () => {
    const answer = "Tags stop it: see [the queue post](/writing/lock-free-queue#tags) and [ABA](/wiki/aba-problem/).";
    expect(sourcesOf(answer, pages).map((source) => source.title)).toEqual(["Writing a lock-free queue from scratch", "ABA problem"]);
  });

  it("adds a page whose full title the answer quotes, but not a short word that happens to match", () => {
    const answer = "Your post “Writing a lock-free queue from scratch” covers it, and paging is a different subject.";
    expect(sourcesOf(answer, pages).map((source) => source.href)).toEqual(["/writing/lock-free-queue"]);
  });

  it("never invents a page and ignores links to other sites", () => {
    const answer = "See [here](https://example.com/writing/lock-free-queue) and [there](/writing/not-a-post).";
    expect(sourcesOf(answer, pages)).toEqual([]);
  });

  it("keeps at most four and none twice", () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ title: `Post number ${i}`, href: `/writing/p${i}` }));
    const answer = many.map((page) => `[x](${page.href}) [y](${page.href})`).join(" ");
    expect(sourcesOf(answer, many)).toHaveLength(4);
  });
});

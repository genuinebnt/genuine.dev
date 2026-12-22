import { describe, expect, it } from "vitest";
import { leadsToHeadline, navigatesInPlace } from "./navMotion";

const plain = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
const here = { origin: "https://blog.test", pathname: "/writing" };
const link = (href: string, extra: Partial<{ target: string; download: boolean }> = {}) => ({ href, target: "", download: false, ...extra });

describe("headline routes", () => {
  it("covers a post, a series, a topic and a wiki page", () => {
    for (const path of ["/writing/raft", "/series/raft", "/topics/rust", "/wiki/book/page"]) expect(leadsToHeadline(path)).toBe(true);
  });

  it("leaves list pages and the editor out", () => {
    for (const path of ["/", "/writing", "/series", "/wiki/book", "/admin/edit/raft"]) expect(leadsToHeadline(path)).toBe(false);
  });
});

describe("links that change this page", () => {
  it("accepts a plain click to another path", () => {
    expect(navigatesInPlace(plain, link("/writing/raft"), here)).toBe(true);
  });

  it("ignores new tabs, downloads, other sites and jumps within the page", () => {
    expect(navigatesInPlace({ ...plain, metaKey: true }, link("/writing/raft"), here)).toBe(false);
    expect(navigatesInPlace({ ...plain, button: 1 }, link("/writing/raft"), here)).toBe(false);
    expect(navigatesInPlace(plain, link("/writing/raft", { target: "_blank" }), here)).toBe(false);
    expect(navigatesInPlace(plain, link("/feed.xml", { download: true }), here)).toBe(false);
    expect(navigatesInPlace(plain, link("https://example.com/x"), here)).toBe(false);
    expect(navigatesInPlace(plain, link("/writing#top"), here)).toBe(false);
  });
});

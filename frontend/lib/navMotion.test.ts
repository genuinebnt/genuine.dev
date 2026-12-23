import { describe, expect, it, vi } from "vitest";
import { LOADING_LINE_DELAY_MS, leadsToHeadline, leadsToPage, navigatesInPlace, startWaiting, untilSlow } from "./navMotion";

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

describe("leadsToPage", () => {
  it("is every page of the site, and not the files and answers beside them", () => {
    for (const path of ["/", "/writing/raft", "/admin/analytics/speed"]) expect(leadsToPage(path)).toBe(true);
    for (const path of ["/api/books/raft", "/uploads/a.png", "/feed.xml", "/social/raft"]) expect(leadsToPage(path)).toBe(false);
  });
});

describe("untilSlow", () => {
  it("keeps the skeleton back until the change of page has been slow", async () => {
    vi.useFakeTimers();
    startWaiting("/writing");
    let slow = false;
    void untilSlow()?.then(() => (slow = true));
    await vi.advanceTimersByTimeAsync(LOADING_LINE_DELAY_MS - 1);
    expect(slow).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(slow).toBe(true);
    vi.useRealTimers();
  });
});

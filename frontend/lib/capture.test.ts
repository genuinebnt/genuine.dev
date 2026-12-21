import { describe, expect, it } from "vitest";
import { noteWithTags, parseCapture, suggestTags, suggestTopic } from "./capture";

describe("parseCapture", () => {
  it("makes the first line the title and keeps the rest as the note", () => {
    expect(parseCapture("hazard pointers cost a fence\nmeasure the store-load fence on every read")).toEqual({ title: "hazard pointers cost a fence", note: "measure the store-load fence on every read", link: null });
  });

  it("files a bare link under its host and path and keeps the link in the note", () => {
    expect(parseCapture("https://www.example.com/blog/hazard-pointers/")).toEqual({ title: "Link: example.com/blog/hazard-pointers", note: "https://www.example.com/blog/hazard-pointers/", link: "https://www.example.com/blog/hazard-pointers/" });
  });

  it("keeps all of a long single line in the note and says nothing for an empty one", () => {
    const long = "word ".repeat(40).trim();
    const captured = parseCapture(long)!;
    expect(captured.title.length).toBeLessThanOrEqual(80);
    expect(captured.note).toBe(long);
    expect(parseCapture("   \n ")).toBeNull();
  });
});

describe("suggestions", () => {
  it("offers only tags and a topic the text itself names", () => {
    const text = "Rust hazard pointers and concurrency";
    expect(suggestTags(text, [{ tag: "rust", count: 9 }, { tag: "concurrency", count: 12 }, { tag: "python", count: 30 }])).toEqual(["concurrency", "rust"]);
    expect(suggestTopic(text, [{ key: "rust", label: "Rust" }, { key: "web", label: "Web" }])).toBe("rust");
    expect(suggestTopic(text, [{ key: "rust", label: "Rust" }, { key: "concurrency", label: "Concurrency" }])).toBeNull();
  });

  it("writes the kept tags under the note", () => {
    expect(noteWithTags({ title: "t", note: "n", link: null }, ["rust"])).toBe("n\n\nTags: rust");
    expect(noteWithTags({ title: "t", note: "", link: null }, [])).toBe("");
  });
});

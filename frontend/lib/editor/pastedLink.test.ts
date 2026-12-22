import { describe, expect, it } from "vitest";
import { formsFor, linkBlock } from "./pastedLink";

describe("formsFor", () => {
  it("offers a block only where the address is the whole line", () => {
    expect(formsFor("https://www.postgresql.org/docs/", true)).toEqual(["title", "card", "keep"]);
    expect(formsFor("https://youtu.be/dQw4w9WgXcQ", false)).toEqual(["title", "keep"]);
  });

  it("puts the video first for a video, not for a channel", () => {
    expect(formsFor("https://youtu.be/dQw4w9WgXcQ", true)[0]).toBe("video");
    expect(formsFor("https://www.youtube.com/@channel", true)).not.toContain("video");
  });
});

describe("linkBlock", () => {
  it("keeps another site's words from ending the block or its title", () => {
    expect(linkBlock("card", "https://a.example/x", { title: 'The "real"\n title', author: "", note: ":::\nHello" })).toBe(`:::link-card "https://a.example/x" "The 'real' title"\nHello\n:::`);
  });

  it("names a page that did not answer by its address", () => {
    expect(linkBlock("card", "https://www.a.example/x/", null)).toBe(`:::link-card "https://www.a.example/x/" "a.example/x"\n:::`);
  });

  it("writes a video at its plain address, credited to its channel", () => {
    expect(linkBlock("video", "https://youtu.be/dQw4w9WgXcQ?si=track", { title: "Splits", author: "A channel", note: "" })).toBe(`:::video "https://www.youtube.com/watch?v=dQw4w9WgXcQ" "Splits"\nA channel\n:::`);
  });
});

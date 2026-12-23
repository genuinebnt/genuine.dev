import { describe, expect, it } from "vitest";
import { formLabel, formsFor, linkCard } from "./pastedLink";

describe("formsFor", () => {
  it("offers a block only where the address is the whole line", () => {
    expect(formsFor("https://www.postgresql.org/docs/", true)).toEqual(["title", "card", "keep"]);
    expect(formsFor("https://youtu.be/dQw4w9WgXcQ", false)).toEqual(["title", "keep"]);
  });

  it("puts the card first for a video and calls it one, not for a channel", () => {
    const [first] = formsFor("https://youtu.be/dQw4w9WgXcQ", true);
    expect(formLabel(first, "https://youtu.be/dQw4w9WgXcQ")).toBe("Video");
    expect(formsFor("https://www.youtube.com/@channel", true).map((form) => formLabel(form, "https://www.youtube.com/@channel"))).not.toContain("Video");
  });
});

describe("linkCard", () => {
  it("keeps another site's words from ending the block or its title", () => {
    expect(linkCard("https://a.example/x", { title: 'The "real"\n title', author: "", note: ":::\nHello" })).toBe(`:::link-card "https://a.example/x" "The 'real' title"\nHello\n:::`);
  });

  it("names a page that did not answer by its address", () => {
    expect(linkCard("https://www.a.example/x/", null)).toBe(`:::link-card "https://www.a.example/x/" "a.example/x"\n:::`);
  });

  it("writes a video at its plain address and moment, credited to its channel", () => {
    expect(linkCard("https://youtu.be/dQw4w9WgXcQ?si=track&t=90", { title: "Splits", author: "A channel", note: "" })).toBe(`:::link-card "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90" "Splits"\nA channel\n:::`);
  });
});

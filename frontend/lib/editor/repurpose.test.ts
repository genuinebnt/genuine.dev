import { describe, expect, it } from "vitest";
import { absoluteLinks, devtoArticle, linkedInPost, parseThread, unknownNumbers, xLength, xThread } from "./repurpose";

const SOURCE = "The queue holds 1,024 slots and ran 3.5 million ops a second on 8 cores.";

describe("the X thread", () => {
  it("counts a link as 23 characters whatever its length", () => {
    expect(xLength(`see https://example.com/${"a".repeat(200)}`)).toBe(4 + 23);
  });

  it("splits the model's answer on --- and drops numbering it added", () => {
    expect(parseThread("1/3 First.\n---\n(2/3) Second.\n---\n3/3: Third.")).toEqual(["First.", "Second.", "Third."]);
    expect(parseThread("One.\n\nTwo.")).toEqual(["One.", "Two."]);
  });

  it("numbers the tweets, ends with the link written by the editor, and flags a tweet that is too long", () => {
    const pieces = xThread(["Short hook.", "x".repeat(300)], "https://site.dev/writing/q", SOURCE);
    expect(pieces.map((piece) => piece.text.slice(0, 4))).toEqual(["1/3 ", "2/3 ", "3/3 "]);
    expect(pieces[2].text).toBe("3/3 Full write-up: https://site.dev/writing/q");
    expect(pieces[1].problems).toEqual(["24 over the limit"]);
    expect(pieces[0].problems).toEqual([]);
  });

  it("flags a link in the middle of the thread and a number the post never says", () => {
    const pieces = xThread(["See https://other.dev now.", "It ran 900 ops."], "https://site.dev/w", SOURCE);
    expect(pieces[0].problems).toEqual(["a link outside the last tweet"]);
    expect(pieces[1].problems).toEqual(["not in the post: 900"]);
  });
});

describe("unknownNumbers", () => {
  it("accepts numbers the post has, with or without thousands commas, and ignores one-digit numbers", () => {
    expect(unknownNumbers("1024 slots, 3.5 million, 8 cores, 2 of them", SOURCE)).toEqual([]);
    expect(unknownNumbers("It handled 99.9 percent", SOURCE)).toEqual(["99.9"]);
  });
});

describe("LinkedIn", () => {
  it("puts the link on its own last line and refuses one the model wrote", () => {
    const piece = linkedInPost("A hook.\n\nRead https://elsewhere.dev too.", "https://site.dev/w", SOURCE);
    expect(piece.text.endsWith("\n\nhttps://site.dev/w")).toBe(true);
    expect(piece.problems).toEqual(["the link is added for you; remove the ones in the text"]);
  });
});

describe("Dev.to", () => {
  it("writes front matter with the canonical link and at most four clean tags, and makes relative addresses full", () => {
    const { text, notes } = devtoArticle({
      title: 'Lock-free "queues"',
      summary: "Why.",
      tags: ["Rust", "lock-free", "data structures", "perf", "extra"],
      url: "https://site.dev/writing/q",
      plainBody: "![diagram](/uploads/a.png) and [more](/writing/b) and [out](https://x.dev)",
      origin: "https://site.dev",
    });
    expect(text.startsWith('---\ntitle: "Lock-free \\"queues\\""\npublished: false\ndescription: "Why."\ntags: rust, lockfree, datastructures, perf\ncanonical_url: https://site.dev/writing/q\n---\n')).toBe(true);
    expect(text).toContain("![diagram](https://site.dev/uploads/a.png) and [more](https://site.dev/writing/b) and [out](https://x.dev)");
    expect(notes.join(" ")).toContain("2 relative addresses were made full");
  });

  it("leaves protocol-relative and absolute addresses alone", () => {
    expect(absoluteLinks("[a](//cdn.dev/x) [b](https://y.dev)", "https://site.dev")).toEqual({ markdown: "[a](//cdn.dev/x) [b](https://y.dev)", changed: 0 });
  });
});

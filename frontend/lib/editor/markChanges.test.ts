// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { markLines, markWords, newLines } from "./markChanges";

const html = (inside: string) => Object.assign(document.createElement("div"), { innerHTML: inside });
const marked = (now: string, before: string, showsGone = true) => {
  const root = html(now);
  markWords(root, html(before), showsGone);
  return root.innerHTML;
};

describe("marking what a version changed", () => {
  it("marks the new words and shows the lost ones where they stood", () => {
    expect(marked("<p>A queue hides it well.</p>", "<p>A long queue hides it.</p>")).toBe("<p>A <del>long</del> queue hides <del>it.</del> <ins>it well.</ins></p>");
  });

  it("only marks what the other lacks in a comparison", () => {
    expect(marked("<p>A queue hides it well.</p>", "<p>A long queue hides it well.</p>", false)).toBe("<p>A queue hides it well.</p>");
    expect(marked("<p>A long queue hides it well.</p>", "<p>A queue hides it well.</p>", false)).toBe("<p>A <ins>long</ins> queue hides it well.</p>");
  });

  it("marks across links and code without breaking them", () => {
    expect(marked("<p>Use <code>pop</code> and wait for it here.</p>", "<p>Use it and wait for it here.</p>", false)).toBe("<p>Use <code><ins>pop</ins></code> and wait for it here.</p>");
    expect(marked("<p>One two <a>three four</a> five six.</p>", "<p>One four five six.</p>", false)).toBe("<p>One <ins>two </ins><a><ins>three</ins> four</a> five six.</p>");
  });

  it("keeps words that end with the text", () => {
    expect(marked("<p>One two three.</p><p>Four five.</p>", "<p>One two three.</p><p>Four five.</p><p>Six.</p>")).toContain("<del>Six.</del>");
  });

  it("leaves a text with nothing in common unmarked", () => {
    expect(marked("<p>All of it is new now.</p>", "<p>Nothing here stayed at all.</p>")).toBe("<p>All of it is new now.</p>");
  });

  it("marks the lines of code that came and went", () => {
    expect(markLines("```rust\na\nc\n```", "```rust\na\nb\n```", true)).toBe('```rust del="2" ins="3"\na\nb\nc\n```');
    expect(markLines("```rust\na\nc\n```", "```rust\na\nb\n```", false)).toBe('```rust ins="2"\na\nc\n```');
    expect([...newLines("x\ny\nz", "x\nz")]).toEqual([2]);
  });
});

import { describe, expect, it } from "vitest";
import { mergeThreeWay, splitBlocks } from "./merge3";

const base = ["# Title", "The log is written first.", "Then the page.", "Last words."].join("\n\n");

describe("splitBlocks", () => {
  it("keeps a blank line inside a code fence as part of the code", () => {
    const text = "Intro.\n\n```rust\nlet a = 1;\n\nlet b = 2;\n```\n\nOutro.";
    expect(splitBlocks(text)).toEqual(["Intro.", "```rust\nlet a = 1;\n\nlet b = 2;\n```", "Outro."]);
  });
});

describe("mergeThreeWay", () => {
  it("keeps the owner's edit and the server's when they are in different blocks", () => {
    const ours = base.replace("Last words.", "Last words, mine.");
    const theirs = base.replace("The log is written first.", "The log is written before the page.");

    const merged = mergeThreeWay(base, ours, theirs);

    expect(merged?.text).toBe(
      ["# Title", "The log is written before the page.", "Then the page.", "Last words, mine."].join("\n\n"),
    );
    expect(merged?.taken).toBe(1);
  });

  it("takes the server's text whole when the owner has not typed", () => {
    const theirs = base.replace("Then the page.", "Then the data page.");
    expect(mergeThreeWay(base, base, theirs)).toEqual({ text: theirs, taken: 1 });
  });

  it("keeps the owner's text when the server's is unchanged or the same", () => {
    const ours = `${base}\n\nAdded.`;
    expect(mergeThreeWay(base, ours, base)?.text).toBe(ours);
    expect(mergeThreeWay(base, ours, ours)?.text).toBe(ours);
  });

  it("reports a conflict when both changed the same block differently", () => {
    const ours = base.replace("Then the page.", "Then the page, mine.");
    const theirs = base.replace("Then the page.", "Then the data page.");
    expect(mergeThreeWay(base, ours, theirs)).toBeNull();
  });

  it("is not a conflict when both made the same change to a block", () => {
    const both = base.replace("Then the page.", "Then the data page.");
    expect(mergeThreeWay(base, both, both)?.text).toBe(both);
  });

  it("keeps a block the server added and a different one the owner added", () => {
    const ours = base.replace("Last words.", "Last words.\n\nOwner's afterword.");
    const theirs = base.replace("# Title", "# Title\n\nAn opening the assistant wrote.");

    const merged = mergeThreeWay(base, ours, theirs);

    expect(merged?.text).toBe(
      ["# Title", "An opening the assistant wrote.", "The log is written first.", "Then the page.", "Last words.", "Owner's afterword."].join("\n\n"),
    );
  });

  it("lets the owner delete a block the server left alone", () => {
    const ours = base.replace("The log is written first.\n\n", "");
    const theirs = base.replace("Last words.", "Last words, edited.");
    expect(mergeThreeWay(base, ours, theirs)?.text).toBe(["# Title", "Then the page.", "Last words, edited."].join("\n\n"));
  });
});

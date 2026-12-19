import { describe, expect, it } from "vitest";
import { diffWords, wordDelta } from "./wordDiff";

const joined = (ops: ReturnType<typeof diffWords>, ...kinds: string[]) =>
  ops.filter((o) => kinds.includes(o.op)).map((o) => o.text).join("");

describe("diffWords", () => {
  it("keeps the shared words and marks only the ones that change", () => {
    const ops = diffWords("The cache is quite a bit faster than the disk.", "The cache is far faster than the disk.");
    expect(ops.filter((o) => o.op === "del").map((o) => o.text.trim())).toEqual(["quite a bit"]);
    expect(ops.filter((o) => o.op === "ins").map((o) => o.text.trim())).toEqual(["far"]);
  });

  it("rebuilds both texts from its parts", () => {
    const before = "Each lookup basically has to walk the whole chain in order to find the key.";
    const after = "Each lookup walks the whole chain to find the key.";
    const ops = diffWords(before, after);
    expect(joined(ops, "keep", "del")).toBe(before);
    expect(joined(ops, "keep", "ins")).toBe(after);
  });

  it("puts a deletion before the insertion that replaces it", () => {
    const ops = diffWords("a old b", "a new b");
    const order = ops.map((o) => o.op);
    expect(order.indexOf("del")).toBeLessThan(order.indexOf("ins"));
  });

  it("shows identical text as one kept stretch", () => {
    expect(diffWords("same words", "same words")).toEqual([{ op: "keep", text: "same words" }]);
  });

  it("falls back to taking the whole text out and putting the new text in when it is very long", () => {
    const long = "word ".repeat(700);
    const ops = diffWords(long, `${long}more`);
    expect(ops.map((o) => o.op)).toEqual(["del", "ins"]);
  });

  it("counts the words gained or lost", () => {
    expect(wordDelta(diffWords("one two three four", "one two"))).toBe(-2);
  });
});

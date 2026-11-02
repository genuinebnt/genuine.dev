import { describe, expect, it } from "vitest";
import { findInText, findTerms } from "./findInText";

describe("findTerms", () => {
  it("drops one-letter words and repeats, and stems plurals", () => {
    expect(findTerms("a Queues queue")).toEqual(["queue"]);
  });
});

describe("findInText", () => {
  it("matches words that start with a term, never the middle of a word", () => {
    const text = "Retry the queue; a requeue is not a retry loop.";
    expect(findInText(text, ["retry"]).map(([a, b]) => text.slice(a, b))).toEqual(["Retry", "retry"]);
  });

  it("returns nothing for no terms", () => {
    expect(findInText("anything", [])).toEqual([]);
  });

  it("treats regex characters in a term as text", () => {
    expect(findInText("c++ and c", ["c++"])).toEqual([[0, 3]]);
  });
});

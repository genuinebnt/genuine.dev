import { describe, expect, it } from "vitest";
import { continueInstruction, joined } from "./continuation";

describe("joined", () => {
  it("puts one space between the words before and a new sentence, and none before punctuation or after a space", () => {
    expect(joined("The log is written.", "Then the page.", "")).toBe(" Then the page.");
    expect(joined("The log is written ", "first.", "")).toBe("first.");
    expect(joined("The log is written", ", then flushed.", "")).toBe(", then flushed.");
  });

  it("drops the words the model repeats from before the caret", () => {
    expect(joined("The log is written first.", "The log is written first. The page waits.", "")).toBe(" The page waits.");
  });

  it("stops where the words after the caret begin", () => {
    expect(joined("The log is written ", "first, because it is sequential. The page is written later.", "The page is written later.")).toBe("first, because it is sequential. ");
  });

  it("keeps a short overlap, which may be chance", () => {
    expect(joined("It is in the", "the log.", "")).toBe(" the log.");
  });

  it("is empty when the answer only repeats what is there", () => {
    expect(joined("The log is written first.", "The log is written first.", "")).toBe("");
  });
});

describe("continueInstruction", () => {
  it("asks for words that lead into what follows only when something follows", () => {
    expect(continueInstruction({ before: "a", after: "b" })).toContain("lead into the text just after");
    expect(continueInstruction({ before: "a", after: " " })).not.toContain("just after");
  });
});

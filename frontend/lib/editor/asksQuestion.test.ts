import { describe, expect, it } from "vitest";
import { asksQuestion } from "./asksQuestion";

describe("asksQuestion", () => {
  it.each(["Is this accurate? Answer briefly.", "why does this need an fsync", "What is a torn page?", "Explain this to me", "Can you explain this?", "is that true"])("answers %j", (typed) => {
    expect(asksQuestion(typed)).toBe(true);
  });

  it.each(["make it shorter", "Can you make this shorter?", "Could this be a list?", "please drop the second sentence", "add an example", "How about a warmer tone?", "Rewrite as a question", "less formal"])("changes the text for %j", (typed) => {
    expect(asksQuestion(typed)).toBe(false);
  });
});

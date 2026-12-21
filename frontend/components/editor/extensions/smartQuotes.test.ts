import { describe, expect, it } from "vitest";
import { curlyQuote } from "./smartQuotes";

describe("curlyQuote", () => {
  it("opens a quote at the start of a line, after a space or after an opening bracket", () => {
    expect(curlyQuote('"', "")).toBe("\u201C");
    expect(curlyQuote('"', " ")).toBe("\u201C");
    expect(curlyQuote("'", "(")).toBe("\u2018");
  });

  it("closes a quote after a word and turns an apostrophe the same way", () => {
    expect(curlyQuote('"', "d")).toBe("\u201D");
    expect(curlyQuote("'", "n")).toBe("\u2019");
  });

  it("opens a quote that follows a dash", () => {
    expect(curlyQuote('"', "\u2014")).toBe("\u201C");
  });
});

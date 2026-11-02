import { describe, expect, it } from "vitest";
import { highlightParts, rankSuggestions, type Suggestion } from "./suggest";

describe("highlightParts", () => {
  it("marks the typed prefix and keeps the rest plain", () => {
    expect(highlightParts("Borrow checker", "bor")).toEqual([
      { text: "Bor", hit: true },
      { text: "row checker", hit: false },
    ]);
  });

  it("marks every typed word wherever it occurs", () => {
    const marked = highlightParts("Lifetimes and the borrow checker", "borrow life")
      .filter((part) => part.hit)
      .map((part) => part.text);
    expect(marked).toEqual(["Life", "borrow"]);
  });

  it("matches through accents", () => {
    expect(highlightParts("Café menu", "cafe")[0]).toEqual({ text: "Café", hit: true });
  });

  it("returns one plain part when nothing is typed", () => {
    expect(highlightParts("Anything", "  ")).toEqual([{ text: "Anything", hit: false }]);
  });
});

describe("rankSuggestions", () => {
  const items: Suggestion[] = [
    { value: "Ownership and borrowing" },
    { value: "Async runtimes", detail: "tokio" },
    { value: "Pin and unpin" },
  ];

  it("returns the list as given when nothing is typed", () => {
    expect(rankSuggestions(items, "", 2).map((s) => s.value)).toEqual(["Ownership and borrowing", "Async runtimes"]);
  });

  it("finds a suggestion through a typo", () => {
    expect(rankSuggestions(items, "ownrship")[0]?.value).toBe("Ownership and borrowing");
  });

  it("finds a suggestion by its detail", () => {
    expect(rankSuggestions(items, "tokio")[0]?.value).toBe("Async runtimes");
  });

  it("returns nothing when no word matches", () => {
    expect(rankSuggestions(items, "zzzz")).toEqual([]);
  });
});

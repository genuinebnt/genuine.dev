import { describe, expect, it } from "vitest";
import { filterAndSort } from "./settingsList";

const tags = [{ name: "async-rust" }, { name: "atomics" }, { name: "async" }];
const text = (tag: { name: string }) => tag.name;

describe("filterAndSort", () => {
  it("keeps rows that contain every typed word, ignoring case", () => {
    expect(filterAndSort(tags, "ASYNC", text).map(text)).toEqual(["async-rust", "async"]);
    expect(filterAndSort(tags, "async rust", text).map(text)).toEqual(["async-rust"]);
  });

  it("returns every row for an empty filter and never reorders the input", () => {
    const sorted = filterAndSort(tags, "  ", text, (a, b) => a.name.localeCompare(b.name));
    expect(sorted.map(text)).toEqual(["async", "async-rust", "atomics"]);
    expect(tags.map(text)).toEqual(["async-rust", "atomics", "async"]);
  });
});

import { describe, expect, it } from "vitest";
import { suggestTags } from "./tagSuggestions";

const others = [
  { topic: "systems", tags: ["rust", "memory"] },
  { topic: "systems", tags: ["rust", "atomics", "memory"] },
  { topic: "web", tags: ["css", "rust"] },
  { topic: "web", tags: ["css"] },
];

describe("suggestTags", () => {
  it("puts the tags of the closest documents first", () => {
    expect(suggestTags({ topic: "systems", tags: ["rust"] }, others, 3)).toEqual(["memory", "atomics", "css"]);
  });

  it("never offers a tag the document has, whatever its case", () => {
    expect(suggestTags({ topic: "systems", tags: ["Memory"] }, others, 5)).not.toContain("memory");
  });

  it("offers nothing for a document that says nothing about itself yet", () => {
    expect(suggestTags({ topic: "", tags: [] }, others, 3)).toEqual([]);
  });
});

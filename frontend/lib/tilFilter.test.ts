import { describe, expect, it } from "vitest";
import { filterTils, tilTopics } from "./til";

const note = (title: string, topic: string, summary: string | null = null) => ({ title, summary, metadata: { topic } });
const notes = [note("fsync is not a barrier", "postgres", "durability"), note("ABA needs a tag, not luck", "rust"), note("Page cache and fsync", "linux")];

describe("the TIL list", () => {
  it("offers only topics that have notes, most notes first", () => {
    expect(tilTopics([...notes, note("Another rust one", "rust")])).toEqual([
      { key: "rust", count: 2 },
      { key: "linux", count: 1 },
      { key: "postgres", count: 1 },
    ]);
  });

  it("matches every typed word in the title or summary, in any order", () => {
    expect(filterTils(notes, null, "fsync").map((n) => n.title)).toEqual(["fsync is not a barrier", "Page cache and fsync"]);
    expect(filterTils(notes, null, "durability fsync")).toHaveLength(1);
    expect(filterTils(notes, null, "fsync rust")).toHaveLength(0);
  });

  it("narrows by topic and by words together", () => {
    expect(filterTils(notes, "linux", "fsync").map((n) => n.title)).toEqual(["Page cache and fsync"]);
    expect(filterTils(notes, "rust", "")).toHaveLength(1);
  });
});

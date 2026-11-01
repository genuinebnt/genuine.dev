import { describe, expect, it } from "vitest";
import { withRecentSearch } from "./recent";

describe("withRecentSearch", () => {
  it("puts the newest first and drops an earlier repeat in any case", () => {
    expect(withRecentSearch(["raft", "Queue"], "queue")).toEqual(["queue", "raft"]);
  });

  it("keeps six and ignores a blank search", () => {
    const six = ["a", "b", "c", "d", "e", "f"];
    expect(withRecentSearch(six, "g")).toEqual(["g", "a", "b", "c", "d", "e"]);
    expect(withRecentSearch(six, "  ")).toBe(six);
  });
});

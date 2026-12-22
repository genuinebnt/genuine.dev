import { describe, expect, it } from "vitest";
import { matchesFilledIn, type MissingPage } from "./missingPages";

const page = (path: string, suggestion: string | null): MissingPage => ({ path, views: 3, from: null, suggestion });

describe("matchesFilledIn", () => {
  it("says how many addresses have a match, and nothing when none has", () => {
    expect(matchesFilledIn([page("/writing/a", "/writing/b"), page("/writing/feed.php", null)])).toBe("1 of 2 has a close match filled in. Nothing changes until you save.");
    expect(matchesFilledIn([page("/writing/a", "/writing/b"), page("/writing/c", "/writing/d")])).toMatch(/^All have /);
    expect(matchesFilledIn([page("/writing/a", "/writing/b")])).toMatch(/^It has /);
    expect(matchesFilledIn([page("/writing/feed.php", null)])).toBeNull();
  });
});

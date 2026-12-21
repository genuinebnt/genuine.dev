import { describe, expect, it } from "vitest";
import { EXTRAS, savedNameFor } from "./routines";

describe("finding the owner's copy of a starter", () => {
  it("takes the routine of that name, or a numbered copy, and nothing that only starts the same", () => {
    expect(savedNameFor("weekly-review", ["weekly-review", "stale-drafts"])).toBe("weekly-review");
    expect(savedNameFor("weekly-review", ["weekly-review-2"])).toBe("weekly-review-2");
    expect(savedNameFor("weekly-review", ["weekly-review-extra", "other"])).toBeNull();
  });

  it("leaves out comments triage, which has nothing to do without a comment", () => {
    expect(EXTRAS.map((extra) => extra.key)).not.toContain("comments-triage");
  });
});

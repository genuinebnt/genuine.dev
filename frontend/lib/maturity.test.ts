import { describe, expect, it } from "vitest";
import { postMaturity, promotion, type PromotionInput } from "./maturity";

const now = Date.parse("2026-12-21T00:00:00Z");
const base: PromotionInput = { maturity: "budding", edits: 4, backlinks: 6, publishedAt: "2026-07-20T00:00:00Z", now, dismissedAt: null };

describe("promotion", () => {
  it("suggests evergreen for a budding post edited, linked and old enough, and says why", () => {
    expect(promotion(base)).toEqual({ to: "evergreen", because: "Edited 4 times, linked from 6 posts, 5 months old." });
  });

  it("waits for each of edits, links and age", () => {
    expect(promotion({ ...base, edits: 3 })).toBeNull();
    expect(promotion({ ...base, backlinks: 2 })).toBeNull();
    expect(promotion({ ...base, publishedAt: "2026-11-01T00:00:00Z" })).toBeNull();
  });

  it("suggests budding for a seedling that has been worked on, never for a draft, an evergreen or an unset one", () => {
    expect(promotion({ ...base, maturity: "seedling", backlinks: 0, publishedAt: "2026-11-01T00:00:00Z" })?.to).toBe("budding");
    expect(promotion({ ...base, publishedAt: null })).toBeNull();
    expect(promotion({ ...base, maturity: "evergreen" })).toBeNull();
    expect(promotion({ ...base, maturity: null })).toBeNull();
  });

  it("stays quiet for 90 days after a Not yet", () => {
    expect(promotion({ ...base, dismissedAt: now - 30 * 86_400_000 })).toBeNull();
    expect(promotion({ ...base, dismissedAt: now - 91 * 86_400_000 })).not.toBeNull();
  });
});

describe("postMaturity", () => {
  it("reads only a known value", () => {
    expect(postMaturity({ maturity: "budding" })).toBe("budding");
    expect(postMaturity({ maturity: "ripe" })).toBeNull();
    expect(postMaturity(undefined)).toBeNull();
  });
});

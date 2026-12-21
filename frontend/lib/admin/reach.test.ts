import { describe, expect, it } from "vitest";
import { barShares, rowsFor, type Reach } from "./reach";

const reach: Reach = {
  reads: [
    { name: "analytics.overview", summary: "Views and readers for a period.", outside_text: false },
    { name: "comments.list", summary: "Comments waiting for a decision.", outside_text: true },
  ],
  planned: [{ method: "DELETE", path: "/admin/comments/{id}", tier: "T3" }],
  excluded: [{ method: "GET", path: "/admin/keys", reason: "holds secrets" }],
};

describe("what the assistant can reach", () => {
  it("marks a read that carries strangers' words", () => {
    const chips = rowsFor(reach, "reads", "").map((row) => row.chip);
    expect(chips).toEqual(["read", "outside text"]);
  });

  it("filters by every word, in the name or the sentence", () => {
    expect(rowsFor(reach, "reads", "comments decision").map((row) => row.name)).toEqual(["comments.list"]);
    expect(rowsFor(reach, "reads", "comments views")).toEqual([]);
  });

  it("shows a planned write with its tier and says it has no tool yet", () => {
    const [row] = rowsFor(reach, "planned", "");
    expect(row.chip).toBe("T3");
    expect(row.words).toBe("No tool yet.");
  });

  it("gives the left-out reason as the sentence", () => {
    expect(rowsFor(reach, "excluded", "secrets")[0].words).toBe("holds secrets");
  });

  it("splits the bar into shares that add up to 100", () => {
    const shares = barShares(reach);
    expect(shares.reduce((sum, n) => sum + n, 0)).toBe(100);
    expect(barShares({ reads: [], planned: [], excluded: [] })).toEqual([0, 0, 0]);
  });
});

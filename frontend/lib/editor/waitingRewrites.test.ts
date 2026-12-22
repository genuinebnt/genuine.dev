import { describe, expect, it } from "vitest";
import { parseKept, withKept, type KeptRewrite } from "./waitingRewrites";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;
const rewrite: KeptRewrite = { from: 1, to: 9, current: "Old text", original: "Old text", content: [{ type: "text", text: "New text" }], kind: "Shorten", tweaks: [] };

describe("suggestions kept across a reload", () => {
  it("gives back what was kept for a draft and drops what is over a week old or not readable", () => {
    const stored = JSON.stringify({ fresh: { savedAt: NOW - DAY, rewrites: [rewrite] }, old: { savedAt: NOW - 8 * DAY, rewrites: [rewrite] }, odd: { savedAt: NOW } });
    expect(Object.keys(parseKept(stored, NOW))).toEqual(["fresh"]);
    expect(parseKept("{not json", NOW)).toEqual({});
    expect(parseKept(null, NOW)).toEqual({});
  });

  it("forgets a draft once nothing waits in it, and keeps only the twenty newest drafts", () => {
    const one = withKept({}, "a", [rewrite], NOW);
    expect(one.a.rewrites).toHaveLength(1);
    expect(withKept(one, "a", [], NOW)).toEqual({});
    const many = Array.from({ length: 25 }, (_, i) => `d${i}`).reduce((kept, slug, i) => withKept(kept, slug, [rewrite], NOW + i), {});
    expect(Object.keys(many)).toHaveLength(20);
    expect(many).toHaveProperty("d24");
    expect(many).not.toHaveProperty("d0");
  });
});

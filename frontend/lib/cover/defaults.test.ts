import { describe, expect, it } from "vitest";
import type { PostItem } from "../api";
import { withDefaultCovers } from "./defaults";
import { parseCover } from "./schema";

const topics = [{ key: "systems", cover: "sys" as const }];

const post = (slug: string, date: string | null, fields: Partial<PostItem> = {}, metadata: Record<string, unknown> = {}): PostItem => ({
  slug,
  title: slug,
  summary: null,
  reading_min: 3,
  date,
  updated: "2026-01-01",
  metadata: { topic: "systems", ...metadata },
  ...fields,
});

const motifsOf = (posts: PostItem[]) => posts.map((entry) => parseCover(entry.metadata?.cover)?.motif);

describe("withDefaultCovers", () => {
  const series = Array.from({ length: 8 }, (_, i) => post(`parser-${i}`, `2026-01-0${i + 1}`, { title: `Crafting a parser, part ${i + 1}` }));

  it("gives posts of one topic, even about one subject, different drawings", () => {
    const motifs = motifsOf(withDefaultCovers(series, topics));
    expect(motifs.every(Boolean)).toBe(true);
    expect(new Set(motifs).size).toBe(series.length);
  });

  it("keeps older posts' covers when a new one is published", () => {
    const before = motifsOf(withDefaultCovers(series, topics));
    const newer = post("parser-new", "2026-02-01", { title: "Crafting a parser, again" });
    expect(motifsOf(withDefaultCovers([newer, ...series], topics)).slice(1)).toEqual(before);
  });

  it("leaves a chosen cover alone and picks a different one for the others", () => {
    const chosen = { motif: "cmp-parser", seed: 7 };
    const [own, other] = withDefaultCovers([post("mine", "2026-03-01", {}, { cover: chosen }), series[0]], topics);
    expect(own.metadata?.cover).toEqual(chosen);
    expect(parseCover(other.metadata?.cover)?.motif).not.toBe("cmp-parser");
  });

  it("treats a stored motif the catalogue does not have as no choice", () => {
    const [entry] = withDefaultCovers([post("old", "2026-01-01", {}, { cover: { motif: "gone-motif", seed: 1 } })], topics);
    expect(parseCover(entry.metadata?.cover)).toBeDefined();
  });
});

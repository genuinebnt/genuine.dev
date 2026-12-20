import { describe, expect, it } from "vitest";
import type { PostItem } from "./api";
import { feedRows } from "./feeds";
import type { SeriesRecord } from "./series";
import type { Topic } from "./topic";

const topic = (key: string): Topic => ({ key, label: key.toUpperCase(), tone: "acc", color: "#112233", description: "", cover: "rust", start_here: [] });
const post = (topicKey: string): PostItem => ({ slug: topicKey, title: "", summary: null, reading_min: 1, date: null, updated: "2026-11-02", metadata: { topic: topicKey } });
const series = (slug: string, parts: number): SeriesRecord =>
  ({ slug, name: slug, parts: Array.from({ length: parts }) }) as unknown as SeriesRecord;

describe("feedRows", () => {
  it("lists everything, the TIL notes and the changelog first, then only topics and series with something published", () => {
    const rows = feedRows([topic("rust"), topic("empty")], [post("rust")], [series("lock-free", 3), series("planned", 0)]);
    expect(rows.map((r) => r.path)).toEqual(["/feed.xml", "/til.xml", "/changelog.xml", "/topics/rust.xml", "/series/lock-free.xml"]);
  });

  it("lists only the site-wide feeds while the owner has topic and series feeds off", () => {
    const rows = feedRows([topic("rust")], [post("rust")], [series("lock-free", 3)], false);
    expect(rows.map((r) => r.path)).toEqual(["/feed.xml", "/til.xml", "/changelog.xml"]);
  });
});

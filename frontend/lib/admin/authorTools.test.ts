import { describe, expect, it } from "vitest";
import {
  compactCount,
  linksToShow,
  goalHeading,
  healthRows,
  importKindOf,
  importSummary,
  nextSlotLabel,
  titleList,
  type ReviewLink,
} from "./authorTools";

const link = (token: string, state: ReviewLink["state"]): ReviewLink => ({
  token,
  state,
  access: "comment",
  expires_at: "2026-11-08T00:00:00Z",
  created_at: "2026-11-01T00:00:00Z",
  comments: 0,
  unresolved: 0,
  views: 0,
});

describe("linksToShow", () => {
  const tokens = (links: ReviewLink[]) => linksToShow(links).map((shown) => shown.token);

  it("shows every open link, not only the newest", () => {
    expect(tokens([link("a", "revoked"), link("b", "open"), link("c", "open")])).toEqual(["b", "c"]);
  });

  it("keeps a closed link while its comments wait for an answer", () => {
    expect(tokens([link("a", "expired"), { ...link("b", "expired"), unresolved: 2 }])).toEqual(["b"]);
  });
});

describe("compactCount", () => {
  it("keeps one decimal under a hundred thousand", () => {
    expect(compactCount(980)).toBe("980");
    expect(compactCount(9812)).toBe("9.8k");
    expect(compactCount(10_000)).toBe("10k");
    expect(compactCount(123_456)).toBe("123k");
  });
});

describe("goalHeading", () => {
  it("spells small goals out and keeps the singular right", () => {
    expect(goalHeading(2)).toBe("Two posts a month, kept honest.");
    expect(goalHeading(1)).toBe("One post a month, kept honest.");
    expect(goalHeading(12)).toBe("12 posts a month, kept honest.");
  });
});

describe("nextSlotLabel", () => {
  const wednesday = new Date("2026-11-04T09:00:00Z");
  it("names the weekday, or today", () => {
    expect(nextSlotLabel({ date: "2026-11-10", hour: 9 }, wednesday)).toBe("next slot Tue");
    expect(nextSlotLabel({ date: "2026-11-04", hour: 9 }, wednesday)).toBe("next slot today");
    expect(nextSlotLabel(null, wednesday)).toBeNull();
  });
});

const SAFE = { alert: "ok" as const, reason: "Backups restore: the latest drills passed.", newest_good_dump: null, newest_good_content_backup: null, last_passed_at: null };

describe("healthRows", () => {
  const doc = (slug: string, title: string) => ({ slug, title });
  const empty = { broken_links: [], unreachable_links: [], outdated_crates: [], orphans: [], stale: [], images_without_alt: [], untouched_months: 12, unindexed_pages: [], links_checked_at: null, backup_safety: SAFE };

  it("words each problem the board's way, worst first", () => {
    const rows = healthRows({
      unreachable_links: [{ url: "https://slow.dev/p", state: "timeout", docs: [doc("raft", "Raft")] }],
      broken_links: [
        { url: "https://a.dev/x", status: 404, docs: [doc("ch", "Consistent hashing"), doc("raft", "Raft")] },
        { url: "https://b.dev/y", status: 404, docs: [doc("raft", "Raft"), doc("explain", "EXPLAIN")] },
        { url: "https://c.dev/z", status: 404, docs: [doc("ch", "Consistent hashing")] },
      ],
      outdated_crates: [{ name: "tokio", pinned: ["1.38"], latest: "1.47.1", docs: [doc("a", "A"), doc("b", "B")] }],
      orphans: [{ ...doc("logic", "Logic bugs in checkout"), link_from: [] }],
      stale: [
        { ...doc("old", "Old"), updated_at: "2024-01-01T00:00:00Z", views_30d: 900 },
        { ...doc("older", "Older"), updated_at: "2023-01-01T00:00:00Z", views_30d: 300 },
      ],
      images_without_alt: [],
      untouched_months: 18,
      unindexed_pages: [],
      links_checked_at: null,
      backup_safety: SAFE,
    });
    expect(rows.map((r) => [r.tone, r.title, r.detail])).toEqual([
      ["e", "3 external links return 404", "Consistent hashing · Raft · EXPLAIN"],
      ["w", "1 external link did not answer", "Raft"],
      ["w", "tokio 1.38 in 2 posts; latest is 1.47", "code blocks pin an old version"],
      ["w", '"Logic bugs in checkout" has no links in', "an orphan on the graph"],
      ["i", "2 posts untouched for 18 months", "still read: 1.2k views last month"],
    ]);
  });

  it("puts a backup that cannot be restored above every other problem, with the reason", () => {
    const failing = { ...SAFE, alert: "failing" as const, reason: "The latest dump restore drill failed: documents is empty" };
    const broken = [{ url: "https://a.dev/x", status: 404, docs: [doc("ch", "Consistent hashing")] }];
    const rows = healthRows({ ...empty, broken_links: broken, backup_safety: failing });
    expect(rows.map((r) => [r.key, r.tone])).toEqual([["backups", "e"], ["links", "e"]]);
    expect(rows[0].detail).toContain("documents is empty");
  });

  it("lists what the Library's Site health panel counts: images without alt text and pages missing from search", () => {
    const rows = healthRows({ ...empty, images_without_alt: [{ ...doc("raft", "Raft"), images: 2 }], unindexed_pages: [doc("sql", "SQL")] });
    expect(rows.map((r) => [r.key, r.title])).toEqual([
      ["alt", "2 images without alt text"],
      ["unindexed", "1 page missing from search"],
    ]);
  });

  it("names the owner's own threshold, and says when nobody reads the old posts", () => {
    const row = healthRows({ ...empty, untouched_months: 6, stale: [{ ...doc("old", "Old"), updated_at: "2024-01-01T00:00:00Z", views_30d: 0 }] })[0];
    expect([row.title, row.detail]).toEqual(["1 post untouched for 6 months", "not read last month"]);
  });

  it("only mentions backups that have not been proven yet as information", () => {
    const rows = healthRows({ ...empty, backup_safety: { ...SAFE, alert: "never_proven" } });
    expect(rows.map((r) => [r.key, r.tone])).toEqual([["backups", "i"]]);
  });

  it("has no rows when nothing is wrong, and counts several orphans in one row", () => {
    expect(healthRows(empty)).toEqual([]);
    const orphans = [doc("a", "A"), doc("b", "B")].map((d) => ({ ...d, link_from: [] }));
    expect(healthRows({ ...empty, orphans })[0].title).toBe("2 posts have no links in");
  });
});

describe("titleList", () => {
  it("caps at three and counts the rest", () => {
    const docs = ["A", "B", "C", "D"].map((t) => ({ slug: t, title: t }));
    expect(titleList(docs)).toBe("A · B · C · +1");
  });
});

describe("importKindOf", () => {
  it("knows notebooks and Markdown by extension and refuses the rest", () => {
    expect(importKindOf("Latency.IPYNB")).toBe("notebook");
    expect(importKindOf("ms-queue.md")).toBe("markdown");
    expect(importKindOf("notes.mdx")).toBe("markdown");
    expect(importKindOf("queue.rs")).toBeNull();
  });
});

describe("importSummary", () => {
  const result = { slug: "s", title: "t", headings: 1, code_blocks: 3, paragraphs: 2, figures: 0 };

  it("reads like the board's toast and leaves out what the draft has none of", () => {
    expect(importSummary(result)).toBe("1 heading, 3 code blocks, 2 paragraphs");
  });

  it("names figures when a notebook brought some", () => {
    expect(importSummary({ ...result, headings: 0, figures: 1 })).toBe("3 code blocks, 2 paragraphs, 1 figure");
  });

  it("says so when nothing came across", () => {
    expect(importSummary({ ...result, headings: 0, code_blocks: 0, paragraphs: 0 })).toBe("an empty draft");
  });
});

// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { Readers } from "../admin/analytics";
import type { AdminNotification, AdminNotificationList } from "../admin/types";
import type { IndexDocument } from "../api";
import { ownerCards, readerCards, readHiddenCards, shownCards, writeHiddenCards } from "./cards";

const now = new Date("2026-12-23T10:00:00Z");
const doc = (slug: string, over: Partial<IndexDocument> = {}): IndexDocument => ({ slug, kind: "post", href: `/writing/${slug}`, title: slug, summary: null, reading_min: 10, date: null, topic: null, tags: [], ...over });
const waits = (id: string, hoursAgo: number): AdminNotification => ({
  id, kind: "comment", title: `Comment ${id}`, body: "", href: `/admin/comments#${id}`, document_slug: null, subject_id: id, quote: null, read_at: null, resolved_at: null,
  created_at: new Date(now.getTime() - hoursAgo * 3_600_000).toISOString(),
});
const notices = (over: Partial<AdminNotificationList>): AdminNotificationList => ({ items: [], unread: 0, next_scheduled: null, ...over });
const readers = (value: number, previous: number | null) => ({ has_views: true, kpis: { visitors: { value, previous } } }) as unknown as Readers;

describe("ownerCards", () => {
  it("shows nothing for facts that have not come in or have nothing to say", () => {
    expect(ownerCards(null, null, now)).toEqual([]);
    expect(ownerCards(notices({}), { has_views: false } as Readers, now)).toEqual([]);
  });

  it("says how the last day compares with the one before", () => {
    const sub = (value: number, previous: number | null) => ownerCards(null, readers(value, previous), now)[0].sub;
    expect(sub(36, 45)).toBe("9 fewer than the day before");
    expect(sub(45, 36)).toBe("9 more than the day before");
    expect(sub(36, 36)).toBe("the same as the day before");
    expect(sub(36, null)).toBe("in the last 24 hours");
  });

  it("opens the one thing that waits, and the bell when there are several", () => {
    expect(ownerCards(notices({ items: [waits("a", 2)] }), null, now)[0].href).toBe("/admin/comments#a");
    const [several] = ownerCards(notices({ items: [waits("a", 2), waits("b", 5)] }), null, now);
    expect(several).toMatchObject({ title: "2 things", href: null });
    expect(several.sub).toContain("5 h ago");
  });
});

describe("readerCards", () => {
  it("offers the last unfinished page with the time left, and the newest post that is not the same one", () => {
    const cards = readerCards([doc("wiki-page", { kind: "wiki" }), doc("new"), doc("old")], [{ slug: "gone", percent: 50, updatedAt: 2 }, { slug: "new", percent: 40, updatedAt: 1 }]);
    expect(cards.map(({ id, title, sub }) => [id, title, sub])).toEqual([
      ["continue", "new", "6 min left"],
      ["newest", "old", "10 min"],
    ]);
  });
});

describe("hidden cards", () => {
  beforeEach(() => localStorage.clear());

  it("leaves out what was hidden and remembers it", () => {
    writeHiddenCards(["continue"]);
    expect(shownCards(readerCards([doc("a"), doc("b")], [{ slug: "a", percent: 10, updatedAt: 1 }]), readHiddenCards()).map(({ id }) => id)).toEqual(["newest"]);
  });

  it("reads a damaged choice as nothing hidden", () => {
    localStorage.setItem("genuine:palette-cards-hidden", '{"next":true}');
    expect(readHiddenCards()).toEqual([]);
  });
});

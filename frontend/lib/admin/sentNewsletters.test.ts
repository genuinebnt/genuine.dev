import { describe, expect, it } from "vitest";
import { sentDetail, sentTitle } from "./sentNewsletters";

const entry = { digest: false, title: "An LRU cache is easy", posts: 0, sent: 1212, failed: 2, waiting: 0, queued_at: "2026-12-14T09:00:00Z" };

describe("what was sent", () => {
  it("names the post and how many got it", () => {
    expect(sentTitle(entry)).toBe("An LRU cache is easy");
    expect(sentDetail(entry)).toMatch(/^new post, 1,212 sent, /);
  });

  it("says a digest by its date when the owner wrote no subject, and counts what is still queued", () => {
    const digest = { ...entry, digest: true, title: null, posts: 4, sent: 90, waiting: 10 };
    expect(sentTitle(digest)).toMatch(/^Digest of /);
    expect(sentDetail(digest)).toMatch(/^4 posts, 90 sent, 10 waiting, /);
  });
});

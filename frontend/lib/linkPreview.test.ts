import { describe, expect, it } from "vitest";
import type { IndexDocument } from "./api";
import { previewTarget, wikiPageFor } from "./linkPreview";

const ORIGIN = "https://genuine.dev";
const queue: IndexDocument = {
  slug: "lock-free-queue",
  kind: "post",
  href: "/writing/lock-free-queue",
  title: "Writing a lock-free queue",
  summary: null,
  reading_min: 18,
  date: null,
  topic: "rust",
  tags: [],
};
const byPath = new Map([[queue.href, queue]]);

describe("previewTarget", () => {
  it("finds the page behind a relative, absolute or anchored internal link", () => {
    expect(previewTarget("/writing/lock-free-queue", ORIGIN, byPath)).toBe(queue);
    expect(previewTarget(`${ORIGIN}/writing/lock-free-queue/`, ORIGIN, byPath)).toBe(queue);
    expect(previewTarget("/writing/lock-free-queue#aba", ORIGIN, byPath)).toBe(queue);
  });

  it("ignores other sites, in-page anchors and unpublished paths", () => {
    expect(previewTarget("https://example.com/writing/lock-free-queue", ORIGIN, byPath)).toBeNull();
    expect(previewTarget("#aba", ORIGIN, byPath)).toBeNull();
    expect(previewTarget("/writing/draft", ORIGIN, byPath)).toBeNull();
  });
});

describe("wikiPageFor", () => {
  const mvcc: IndexDocument = { ...queue, slug: "mvcc", kind: "wiki", href: "/wiki/db/mvcc", title: "MVCC" };
  const pages = new Map([
    [queue.href, queue],
    [mvcc.href, mvcc],
  ]);

  it("matches a term to the wiki page of the same title, case aside", () => {
    expect(wikiPageFor("mvcc", pages)).toBe(mvcc);
  });

  it("ignores a post that happens to share the title and terms with no page", () => {
    expect(wikiPageFor("Writing a lock-free queue", pages)).toBeNull();
    expect(wikiPageFor("ABA", pages)).toBeNull();
  });
});

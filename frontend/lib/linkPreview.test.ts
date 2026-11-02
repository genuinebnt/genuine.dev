import { describe, expect, it } from "vitest";
import type { IndexDocument } from "./api";
import { previewTarget } from "./linkPreview";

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

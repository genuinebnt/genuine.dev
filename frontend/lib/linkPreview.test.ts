import { describe, expect, it } from "vitest";
import type { IndexDocument } from "./api";
import { placeCard, previewTarget } from "./linkPreview";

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

describe("placeCard", () => {
  const viewport = { width: 1000, height: 800 };
  const card = { width: 320, height: 160 };

  it("sits under the link when there is room", () => {
    expect(placeCard({ top: 100, bottom: 120, left: 200, width: 80 }, card, viewport)).toEqual({ top: 128, left: 200 });
  });

  it("flips above a link near the bottom of the window", () => {
    expect(placeCard({ top: 700, bottom: 720, left: 200, width: 80 }, card, viewport).top).toBe(532);
  });

  it("stays inside the window's right edge", () => {
    expect(placeCard({ top: 100, bottom: 120, left: 900, width: 80 }, card, viewport).left).toBe(672);
  });
});

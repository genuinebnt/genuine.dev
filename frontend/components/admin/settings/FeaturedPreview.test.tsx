import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PostItem } from "../../../lib/api";
import { COVER_MOTIFS } from "../../../lib/cover/library";
import { FeaturedPreview } from "./FeaturedPreview";

const post = (slug: string, metadata?: Record<string, unknown>): PostItem => ({
  slug,
  title: slug,
  summary: null,
  reading_min: 3,
  date: "2026-01-01",
  updated: "2026-01-01",
  metadata,
});

const leadFrame = (html: string) => html.match(/data-testid="featured-preview-cover">(.*?)<\/span><span class="sl"/s)?.[1] ?? "";

describe("FeaturedPreview lead card", () => {
  it("draws the post's own cover art, as Home does", () => {
    const own = post("lead", { cover: { motif: COVER_MOTIFS[0], seed: 7 } });
    const html = renderToStaticMarkup(createElement(FeaturedPreview, { posts: [own], order: ["lead"], looks: {} }));
    expect(leadFrame(html)).toContain("cva");
  });

  it("falls back to the topic animation when the post has no cover, so the card is never blank", () => {
    const plain = post("lead");
    const html = renderToStaticMarkup(createElement(FeaturedPreview, { posts: [plain], order: ["lead"], looks: {} }));
    expect(leadFrame(html)).toContain("cov cov-");
  });
});

/**
 * The draft as the post page takes it. The editor posts one of these to the preview frame
 * (`/draft-preview`, the site's own post page), so the preview is the reader's page and not a
 * look-alike.
 */

import type { Heading, PostDetail } from "../api";
import type { SeriesRecord } from "../series";
import type { DocMetadata } from "../admin/types";

export type PreviewTheme = "dark" | "light";

export type DraftPreviewMessage = {
  type: "draft-preview";
  theme: PreviewTheme;
  doc: PostDetail;
  series: SeriesRecord | null;
};

/** The frame tells the editor it is listening, so the first draft isn't posted into the void. */
export const PREVIEW_READY = "draft-preview-ready";

/** The `h2`/`h3` of rendered HTML with the anchor ids the renderer gave them. */
export function headingsFrom(html: string): Heading[] {
  const template = document.createElement("template");
  template.innerHTML = html;
  const found: Heading[] = [];
  template.content.querySelectorAll("h2, h3").forEach((heading) => {
    const id = heading.id || heading.querySelector("[id]")?.id || "";
    const text = heading.textContent?.trim() ?? "";
    if (id && text) found.push({ level: heading.tagName === "H2" ? 2 : 3, id, text });
  });
  return found;
}

export type DraftFacts = {
  slug: string;
  title: string;
  summary: string;
  html: string;
  readingMinutes: number;
  words: number;
  kind: string;
  coverImage: string | null;
  metadata: DocMetadata;
  series: { name: string; part: number; label: string | null } | null;
};

const SERIES_SLUG = "draft";

export function previewMessage(facts: DraftFacts, theme: PreviewTheme, today: string): DraftPreviewMessage {
  const slug = facts.slug || "draft";
  const doc: PostDetail = {
    slug,
    title: facts.title || "Untitled",
    summary: facts.summary || null,
    reading_min: facts.readingMinutes,
    date: today,
    updated: today,
    metadata: facts.metadata,
    body_html: facts.html,
    word_count: facts.words,
    headings: headingsFrom(facts.html),
    kind: facts.kind,
    cover_image: facts.coverImage,
    series: facts.series ? { slug: SERIES_SLUG, name: facts.series.name, part: facts.series.part, label: facts.series.label } : null,
    prev: null,
    next: null,
    related: [],
    backlinks: [],
    changes: [],
  };
  const series: SeriesRecord | null = facts.series
    ? {
        slug: SERIES_SLUG,
        name: facts.series.name,
        description: "",
        status: "in_progress",
        planned_parts: [],
        outcomes: [],
        completion: "",
        parts: [
          {
            slug,
            title: doc.title,
            summary: doc.summary,
            part: facts.series.part,
            label: facts.series.label,
            reading_min: facts.readingMinutes,
            status: "published",
            date: today,
            topic: null,
            tags: [],
          },
        ],
      }
    : null;
  return { type: "draft-preview", theme, doc, series };
}

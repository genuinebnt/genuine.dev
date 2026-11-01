/**
 * Editor field state ↔ API document shape.
 *
 * `fieldsFromDoc` / `buildDocMetadata` are the only mapping between TipTap form state
 * and the save payload. `isEditorDirty` compares every editable field (including metadata)
 * so the status-bar unsaved indicator stays accurate.
 */
import type { DocMetadata, EditDoc, SaveReq } from "../admin/types";
import { docWiki, postCtf } from "../metadata";
import {
  applyScheduledMetadata,
  clearScheduledMetadata,
  scheduleInputFromMetadata,
} from "../adminDocs";

export const BLANK_DOC: EditDoc = {
  slug: "",
  kind: "post",
  title: "",
  summary: null,
  status: "draft",
  body_markdown: "",
  cover_image: null,
  series: null,
  metadata: {},
};

export const csv = (value: unknown): string =>
  Array.isArray(value) ? value.join(", ") : "";

export const toList = (v: string): string[] =>
  v.split(",").map((s) => s.trim()).filter(Boolean);

export type EditorFields = {
  title: string;
  slug: string;
  summary: string;
  kind: string;
  status: string;
  body: string;
  coverImage: string | null;
  coverAlt: string;
  featured: boolean;
  tags: string;
  tech: string;
  topic: string;
  seriesName: string;
  seriesPart: string;
  wikiBook: string;
  wikiParent: string;
  ctfEvent: string;
  ctfCategory: string;
  ctfDifficulty: string;
  ctfPlatform: string;
  ctfPoints: string;
  scheduleAt: string;
  metaDescription: string;
  ogImage: string;
  canonical: string;
  noindex: boolean;
};

type SeoMeta = { description?: string; image?: string; canonical?: string; noindex?: boolean };

export function fieldsFromDoc(doc: EditDoc): EditorFields {
  const md = doc.metadata ?? {};
  const seo = (md.seo ?? {}) as SeoMeta;
  const ctf = postCtf(md as Record<string, unknown>);
  return {
    title: doc.title,
    slug: doc.slug,
    summary: doc.summary ?? "",
    kind: doc.kind,
    status: doc.status,
    body: doc.body_markdown,
    coverImage: doc.cover_image,
    coverAlt: (md.coverAlt as string | undefined) ?? "",
    featured: Boolean(md.featured),
    tags: csv(md.tags),
    tech: csv(md.tech),
    topic: (md.topic as string | undefined) ?? "",
    seriesName: doc.series?.name ?? "",
    seriesPart: String(doc.series?.part ?? 1),
    wikiBook: docWiki(md as Record<string, unknown>)?.book ?? "",
    wikiParent: docWiki(md as Record<string, unknown>)?.parent ?? "",
    ctfEvent: ctf?.event ?? "",
    ctfCategory: ctf?.category ?? "",
    ctfDifficulty: ctf?.difficulty ?? "",
    ctfPlatform: ctf?.platform ?? "",
    ctfPoints: ctf?.points !== undefined ? String(ctf.points) : "",
    scheduleAt: scheduleInputFromMetadata(md),
    metaDescription: seo.description ?? "",
    ogImage: seo.image ?? "",
    canonical: seo.canonical ?? "",
    noindex: Boolean(seo.noindex),
  };
}

/** The save request's series: found or created by name, `null` to leave any series. */
export function seriesFromFields(
  fields: Pick<EditorFields, "seriesName" | "seriesPart">,
): SaveReq["series"] {
  const name = fields.seriesName.trim();
  return name ? { name, part: Math.max(1, Math.trunc(Number(fields.seriesPart)) || 1) } : null;
}

export function buildDocMetadata(
  base: DocMetadata,
  fields: Pick<
    EditorFields,
    | "featured" | "topic" | "wikiBook" | "wikiParent"
    | "tags" | "tech" | "kind" | "scheduleAt"
    | "coverAlt" | "metaDescription" | "ogImage" | "canonical" | "noindex"
    | "ctfEvent" | "ctfCategory" | "ctfDifficulty" | "ctfPlatform" | "ctfPoints"
  >,
): DocMetadata {
  let next: DocMetadata = { ...base };
  next.featured = fields.featured;
  if (fields.topic) next.topic = fields.topic;
  else delete next.topic;

  // The admin wiki-tree page (indent/outdent/reorder buttons) owns `order`
  // going forward; this only sets an initial placement when a chapter is
  // first assigned to a book — preserve whatever order it already had.
  if (fields.kind === "wiki" && fields.wikiBook.trim()) {
    const existingOrder = docWiki(base as Record<string, unknown>)?.order ?? 999;
    next.wiki = {
      book: fields.wikiBook.trim(),
      parent: fields.wikiParent.trim() || null,
      order: existingOrder,
    };
  } else delete next.wiki;

  // `postCtf` treats a block without both event and category as "not a write-up", so
  // don't persist a half-filled one — it would round-trip as an empty form anyway.
  const ctfEvent = fields.ctfEvent.trim();
  const ctfCategory = fields.ctfCategory.trim();
  if (ctfEvent && ctfCategory) {
    const points = Number(fields.ctfPoints);
    next.ctf = {
      event: ctfEvent,
      category: ctfCategory,
      ...(fields.ctfDifficulty ? { difficulty: fields.ctfDifficulty } : {}),
      ...(fields.ctfPlatform.trim() ? { platform: fields.ctfPlatform.trim() } : {}),
      ...(fields.ctfPoints.trim() && Number.isFinite(points) ? { points } : {}),
    };
  } else delete next.ctf;
  if (toList(fields.tags).length) next.tags = toList(fields.tags);
  else delete next.tags;
  if (fields.kind === "project" && toList(fields.tech).length) next.tech = toList(fields.tech);
  else delete next.tech;
  if (fields.coverAlt.trim()) next.coverAlt = fields.coverAlt.trim();
  else delete next.coverAlt;

  const seo: SeoMeta = {};
  if (fields.metaDescription.trim()) seo.description = fields.metaDescription.trim();
  if (fields.ogImage.trim()) seo.image = fields.ogImage.trim();
  if (fields.canonical.trim()) seo.canonical = fields.canonical.trim();
  if (fields.noindex) seo.noindex = true;
  if (Object.keys(seo).length) next.seo = seo;
  else delete next.seo;

  next = applyScheduledMetadata(next, fields.scheduleAt);
  return next;
}

export function buildDocMetadataForPublish(
  base: DocMetadata,
  fields: Parameters<typeof buildDocMetadata>[1],
  mode: "now" | "schedule",
  scheduleDate: string,
): DocMetadata {
  const merged = buildDocMetadata(base, fields);
  if (mode === "now") return clearScheduledMetadata(merged);
  return applyScheduledMetadata(merged, scheduleDate);
}

export function isEditorDirty(initial: EditDoc, current: EditorFields): boolean {
  const baseline = fieldsFromDoc(initial);
  return (
    current.title !== baseline.title ||
    current.slug !== baseline.slug ||
    current.summary !== baseline.summary ||
    current.kind !== baseline.kind ||
    current.status !== baseline.status ||
    current.body !== baseline.body ||
    current.coverImage !== baseline.coverImage ||
    current.coverAlt !== baseline.coverAlt ||
    current.featured !== baseline.featured ||
    current.tags !== baseline.tags ||
    current.tech !== baseline.tech ||
    current.topic !== baseline.topic ||
    current.seriesName !== baseline.seriesName ||
    current.seriesPart !== baseline.seriesPart ||
    current.wikiBook !== baseline.wikiBook ||
    current.wikiParent !== baseline.wikiParent ||
    current.scheduleAt !== baseline.scheduleAt ||
    current.metaDescription !== baseline.metaDescription ||
    current.ogImage !== baseline.ogImage ||
    current.canonical !== baseline.canonical ||
    current.noindex !== baseline.noindex
  );
}

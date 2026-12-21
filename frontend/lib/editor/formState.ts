/**
 * Editor field state ↔ API document shape.
 *
 * `fieldsFromDoc` / `buildDocMetadata` are the only mapping between the editor's fields and
 * the save payload. Whether anything changed is the save state machine's (`saveState.ts`).
 */
import type { DocMetadata, EditDoc, SaveReq } from "../admin/types";
import { parseCover } from "../cover/schema";
import { parseCoverFocus, type CoverFocus } from "../cover/focus";
import type { CoverSpec } from "../cover/spec";
import { docWiki, postCtf } from "../metadata";
import { socialSettings } from "../socialCard";
import { draftsFromMetadata, referencesFromDrafts, type ReferenceDraft } from "../references";
import { localInputFromIso, type DocStatus } from "../lifecycle";

export const BLANK_DOC: EditDoc = {
  slug: "",
  kind: "post",
  title: "",
  summary: null,
  status: "draft",
  scheduled_at: null,
  body_markdown: "",
  cover_image: null,
  series: null,
  metadata: {},
  featured: false,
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
  status: DocStatus;
  body: string;
  coverImage: string | null;
  coverAlt: string;
  /** `metadata.coverFocus`: the point of the cover image every crop keeps in frame; `null` crops around the middle. */
  coverFocus: CoverFocus | null;
  featured: boolean;
  tags: string;
  topic: string;
  /** `metadata.glyph`: a few short lines of code drawn on the post's cover. */
  glyph: string;
  /** `metadata.cover`: the chosen cover animation; `null` leaves the topic's animation. */
  cover: CoverSpec | null;
  /** `metadata.goal`: the word count this document is aiming for, as typed; empty for none. */
  wordGoal: string;
  /** `metadata.readFirst`: slugs of the posts or wiki pages to read before this one, comma separated. */
  readFirst: string;
  /** `metadata.level`: beginner, intermediate or advanced; empty for none. */
  level: string;
  /** `metadata.maturity`: seedling, budding or evergreen; empty for none. */
  maturity: string;
  /** `metadata.due`: the draft's own deadline as `YYYY-MM-DD`, shown on the Calendar; empty for none. */
  due: string;
  /** `metadata.postKind`: the kind of post "Start a post" was begun with (tutorial, post-mortem…); empty for none. */
  postKind: string;
  /** `metadata.promise`: the one sentence the post promises its reader; empty for none. */
  promise: string;
  seriesName: string;
  seriesPart: string;
  seriesLabel: string;
  wikiBook: string;
  wikiParent: string;
  ctfEvent: string;
  ctfCategory: string;
  ctfDifficulty: string;
  ctfPlatform: string;
  ctfPoints: string;
  /** local date-and-time value; saved only when `status` is `scheduled`. */
  scheduleAt: string;
  metaDescription: string;
  ogImage: string;
  /** `metadata.social.title`: wording for the share card and `og:title`; empty keeps the post's title. */
  ogTitle: string;
  canonical: string;
  noindex: boolean;
  /** The publish dialog's "Email subscribers": off stores `metadata.notify: false`. */
  emailSubscribers: boolean;
  /** `metadata.references`: papers, blogs, articles and videos the post draws on, in the order shown. */
  references: ReferenceDraft[];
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
    coverFocus: parseCoverFocus(md.coverFocus),
    featured: doc.featured,
    tags: csv(md.tags),
    topic: (md.topic as string | undefined) ?? "",
    glyph: (md.glyph as string | undefined) ?? "",
    cover: parseCover(md.cover) ?? null,
    wordGoal: typeof md.goal === "number" ? String(md.goal) : "",
    readFirst: csv(md.readFirst),
    level: typeof md.level === "string" ? md.level : "",
    maturity: typeof md.maturity === "string" ? md.maturity : "",
    due: typeof md.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(md.due) ? md.due : "",
    postKind: typeof md.postKind === "string" ? md.postKind : "",
    promise: typeof md.promise === "string" ? md.promise : "",
    seriesName: doc.series?.name ?? "",
    seriesPart: String(doc.series?.part ?? 1),
    seriesLabel: doc.series?.label ?? "",
    wikiBook: docWiki(md as Record<string, unknown>)?.book ?? "",
    wikiParent: docWiki(md as Record<string, unknown>)?.parent ?? "",
    ctfEvent: ctf?.event ?? "",
    ctfCategory: ctf?.category ?? "",
    ctfDifficulty: ctf?.difficulty ?? "",
    ctfPlatform: ctf?.platform ?? "",
    ctfPoints: ctf?.points !== undefined ? String(ctf.points) : "",
    scheduleAt: localInputFromIso(doc.scheduled_at),
    metaDescription: seo.description ?? "",
    ogImage: seo.image ?? "",
    ogTitle: socialSettings(md).title ?? "",
    canonical: seo.canonical ?? "",
    noindex: Boolean(seo.noindex),
    emailSubscribers: md.notify !== false,
    references: draftsFromMetadata(md as Record<string, unknown>),
  };
}

/** The save request's series: found or created by name, `null` to leave any series. */
export function seriesFromFields(
  fields: Pick<EditorFields, "seriesName" | "seriesPart" | "seriesLabel">,
): SaveReq["series"] {
  const name = fields.seriesName.trim();
  if (!name) return null;
  return {
    name,
    part: Math.max(1, Math.trunc(Number(fields.seriesPart)) || 1),
    label: fields.seriesLabel.trim() || null,
  };
}

/** A goal is a whole number of words above zero; anything else means no goal. */
export function parseWordGoal(text: string): number | null {
  const words = Math.trunc(Number(text));
  return Number.isFinite(words) && words > 0 ? words : null;
}

export function buildDocMetadata(
  base: DocMetadata,
  fields: Pick<
    EditorFields,
    | "topic" | "glyph" | "cover" | "wordGoal" | "readFirst" | "level" | "maturity" | "due" | "wikiBook" | "wikiParent"
    | "tags" | "kind"
    | "coverAlt" | "coverFocus" | "postKind" | "promise" | "metaDescription" | "ogImage" | "ogTitle" | "canonical" | "noindex"
    | "ctfEvent" | "ctfCategory" | "ctfDifficulty" | "ctfPlatform" | "ctfPoints"
    | "emailSubscribers" | "references"
  >,
): DocMetadata {
  const next: DocMetadata = { ...base };
  // Featuring moved to the ordered list (Settings → Featured); drop the retired pin.
  delete next.featured;
  if (fields.topic) next.topic = fields.topic;
  else delete next.topic;
  if (fields.glyph.trim()) next.glyph = fields.glyph.trim();
  else delete next.glyph;
  if (fields.cover) next.cover = { motif: fields.cover.motif, seed: fields.cover.seed };
  else delete next.cover;
  const goal = parseWordGoal(fields.wordGoal);
  if (goal) next.goal = goal;
  else delete next.goal;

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
  if (toList(fields.readFirst).length) next.readFirst = toList(fields.readFirst);
  else delete next.readFirst;
  if (fields.level) next.level = fields.level;
  else delete next.level;
  if (fields.maturity) next.maturity = fields.maturity;
  else delete next.maturity;
  if (fields.due) next.due = fields.due;
  else delete next.due;
  if (fields.postKind) next.postKind = fields.postKind;
  else delete next.postKind;
  if (fields.promise.trim()) next.promise = fields.promise.trim();
  else delete next.promise;
  if (fields.coverAlt.trim()) next.coverAlt = fields.coverAlt.trim();
  else delete next.coverAlt;
  if (fields.coverFocus) next.coverFocus = fields.coverFocus;
  else delete next.coverFocus;

  const seo: SeoMeta = {};
  if (fields.metaDescription.trim()) seo.description = fields.metaDescription.trim();
  if (fields.ogImage.trim()) seo.image = fields.ogImage.trim();
  if (fields.canonical.trim()) seo.canonical = fields.canonical.trim();
  if (fields.noindex) seo.noindex = true;
  if (Object.keys(seo).length) next.seo = seo;
  else delete next.seo;
  next.social = withShareTitle(base.social, fields.ogTitle);
  if (next.social === undefined) delete next.social;
  const references = referencesFromDrafts(fields.references);
  if (references.length) next.references = references;
  else delete next.references;
  if (fields.emailSubscribers) delete next.notify;
  else next.notify = false;
  return next;
}

/**
 * `metadata.social` with the editor's share title applied. The layout and quote belong to the Author tools' Social card
 * and pass through untouched; a card left holding only the default layout is dropped rather than stored empty.
 */
function withShareTitle(stored: unknown, title: string): Record<string, unknown> | undefined {
  const card: Record<string, unknown> = stored && typeof stored === "object" ? { ...(stored as Record<string, unknown>) } : {};
  if (title.trim()) card.title = title.trim();
  else delete card.title;
  const plain = Object.keys(card).every((key) => key === "layout") && (card.layout === undefined || card.layout === "title");
  return plain ? undefined : card;
}

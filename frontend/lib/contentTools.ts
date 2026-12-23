import { authed } from "./admin/client";
import { plural } from "./plural";

// ── Redirects ──

export type RedirectRow = { from: string; to: string; kind: "rename" | "manual"; created_at: string };

export const adminRedirects = async (): Promise<RedirectRow[]> => (await authed("/api/admin/redirects")).json();

export const adminSaveRedirect = (from: string, to: string) =>
  authed("/api/admin/redirects", { method: "PUT", body: JSON.stringify({ from, to }) });

export const adminDeleteRedirect = (from: string) =>
  authed(`/api/admin/redirects?from=${encodeURIComponent(from)}`, { method: "DELETE" });

// ── Tags ──

export type TagUse = { tag: string; documents: number };
export type TagAlias = { alias: string; tag: string };
/** The sentence readers see for a tag. */
export type TagNote = { tag: string; description: string };
export type TagOverview = { tags: TagUse[]; descriptions: TagNote[]; near_duplicates: TagUse[][]; aliases: TagAlias[] };
/** Fold `from` into `into` (merge, or rename when `from` is one tag); no `into` deletes `from`. */
export type TagChange = { from: string[]; into: string | null };
export type AffectedDocument = { slug: string; title: string; status: string };

export const adminTags = async (): Promise<TagOverview> => (await authed("/api/admin/tags")).json();

/** Sets a tag's description; empty text clears it. */
export const adminSetTagDescription = (tag: string, description: string) =>
  authed("/api/admin/tags/description", { method: "PUT", body: JSON.stringify({ tag, description }) });

export const adminPreviewTagChange = async (change: TagChange): Promise<AffectedDocument[]> =>
  ((await (await authed("/api/admin/tags/preview", { method: "POST", body: JSON.stringify(change) })).json()) as { documents: AffectedDocument[] }).documents;

export const adminApplyTagChange = async (change: TagChange): Promise<number> =>
  ((await (await authed("/api/admin/tags/apply", { method: "POST", body: JSON.stringify(change) })).json()) as { changed: number }).changed;

// ── Series templates ──

export type SeriesTemplate = { key: string; name: string; description: string; parts: { label: string; title: string }[] };

export const adminSeriesTemplates = async (): Promise<SeriesTemplate[]> => (await authed("/api/admin/series/templates")).json();

export const adminCreateSeriesFromTemplate = (template: string, name: string) =>
  authed("/api/admin/series/from-template", { method: "POST", body: JSON.stringify({ template, name }) });

// ── Ideas ──

export type Idea = { id: string; title: string; topic: string | null; target_date: string | null; note: string };
export type Cadence = { days_since_last: number | null; usual_gap_days: number | null };
export type IdeasLane = { ideas: Idea[]; cadence: Cadence };

export const adminIdeas = async (): Promise<IdeasLane> => (await authed("/api/admin/ideas")).json();

export type IdeaFields = { title: string; topic: string | null; target_date: string | null; note: string };

export const adminCreateIdea = async (fields: IdeaFields): Promise<Idea> =>
  (await authed("/api/admin/ideas", { method: "POST", body: JSON.stringify(fields) })).json();

export const adminUpdateIdea = async (id: string, fields: IdeaFields): Promise<Idea> =>
  (await authed(`/api/admin/ideas/${id}`, { method: "PUT", body: JSON.stringify(fields) })).json();

export const adminDeleteIdea = (id: string) => authed(`/api/admin/ideas/${id}`, { method: "DELETE" });

export const adminStartDraftFromIdea = async (id: string): Promise<{ slug: string }> =>
  (await authed(`/api/admin/ideas/${id}/draft`, { method: "POST" })).json();

/** "last post 9 days ago · usual rhythm 7", or what can be said with the data there is. */
export function cadenceLabel({ days_since_last, usual_gap_days }: Cadence): string {
  if (days_since_last === null) return "no posts published yet";
  const ago = days_since_last === 0 ? "last post today" : `last post ${plural(days_since_last, "day")} ago`;
  return usual_gap_days === null ? ago : `${ago} · usual rhythm ${usual_gap_days}`;
}

/** Whether the gap since the last post is past the usual rhythm, so the indicator can warn. */
export function behindRhythm({ days_since_last, usual_gap_days }: Cadence): boolean {
  return days_since_last !== null && usual_gap_days !== null && usual_gap_days > 0 && days_since_last > usual_gap_days;
}

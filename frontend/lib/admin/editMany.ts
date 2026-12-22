import { postTags } from "../metadata";
import type { DocStatus } from "../lifecycle";
import { showToast, showUndoToast } from "../toast";
import { deriveTopic } from "../topic";
import type { SeriesRecord } from "../series";
import { adminListSeries, adminSetSeriesParts, authed } from "./client";
import type { AdminItem } from "./types";

/** One document a change to many touched: what taking it back needs. */
export type ChangedDocument = { slug: string; title: string; version: string; before: string };

export type ManyChanged = { changed: ChangedDocument[]; skipped: { slug: string; title: string; reason: string }[] };

/** What the owner sets on every selected document (Library, with posts selected). */
export type BulkChange = { topic: string } | { tags: { add: string[]; remove: string[] } } | { email: boolean };

const post = async <T>(path: string, body: unknown): Promise<T> => (await authed(path, { method: "POST", body: JSON.stringify(body) })).json();

export const adminEditMany = (slugs: string[], change: BulkChange) => post<ManyChanged>("/api/admin/edit-many", { slugs, change });

/** Puts documents back as they were before a change to many; one edited since keeps its edit and is listed as skipped. */
export const adminUndoMany = (changed: ChangedDocument[]) => post<ManyChanged>("/api/admin/edit-many/undo", { changed });

const tagsOf = (item: AdminItem) => postTags(item.metadata).map((tag) => tag.trim().toLowerCase());

/** How many of `items` a change would touch; the server leaves the others alone by the same rules. */
export function touches(items: AdminItem[], change: BulkChange): number {
  return items.filter((item) => {
    if ("topic" in change) return deriveTopic(item.metadata) !== change.topic;
    if ("email" in change) return item.status !== "published" && (item.metadata.notify !== false) !== change.email;
    const tags = tagsOf(item);
    return change.tags.add.some((tag) => !tags.includes(tag)) || change.tags.remove.some((tag) => tags.includes(tag));
  }).length;
}

/** Every tag on `items` with how many of them carry it, the most common first. */
export function tagCounts(items: AdminItem[]): { tag: string; on: number }[] {
  const counts = new Map<string, number>();
  for (const item of items) for (const tag of new Set(tagsOf(item))) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].map(([tag, on]) => ({ tag, on })).sort((a, b) => b.on - a.on || a.tag.localeCompare(b.tag));
}

/** "Adds 1 tag to 4", "Removes 2 tags from 3", "Changes 4 of 4" when it does both. */
export function tagsSummary(items: AdminItem[], add: string[], remove: string[]): string {
  const tags = (n: number) => `${n} tag${n === 1 ? "" : "s"}`;
  const on = touches(items, { tags: { add, remove } });
  if (add.length > 0 && remove.length > 0) return `Changes ${on} of ${items.length}`;
  if (add.length > 0) return `Adds ${tags(add.length)} to ${on}`;
  if (remove.length > 0) return `Removes ${tags(remove.length)} from ${on}`;
  return "Nothing to save yet";
}

/** The selected posts `series` does not hold yet, in the order they were published, those not out yet last. */
export function joining(items: AdminItem[], series: SeriesRecord): AdminItem[] {
  const parts = new Set(series.parts.map((part) => part.slug));
  const when = (item: AdminItem) => item.published_at ?? item.scheduled_at ?? "9999";
  return items.filter((item) => item.kind === "post" && !parts.has(item.slug)).sort((a, b) => when(a).localeCompare(when(b)) || a.title.localeCompare(b.title));
}

/** "Added at the end, as parts 4 to 7, in the order they were published." */
export function joinsAs(series: SeriesRecord, count: number): string {
  const first = series.parts.length + 1;
  if (count === 0) return "Every selected post is in it already.";
  if (count === 1) return `Added at the end, as part ${first}.`;
  return `Added at the end, as parts ${first} to ${first + count - 1}, in the order they were published.`;
}

/** Where a document sits, as the server keeps it for Undo. */
type Placement = { document: string; series: string | null; part: number | null; label: string | null };

const placements = (all: SeriesRecord[]) =>
  new Map<string, Placement>(all.flatMap((series) => series.parts.map((part) => [part.slug, { document: part.slug, series: series.slug, part: part.part, label: part.label }] as const)));

/** The documents whose place differs between two readings of every series, each as it was and as it is. */
export function moved(before: SeriesRecord[], after: SeriesRecord[]): { was: Placement[]; now: Placement[] } {
  const [from, to] = [placements(before), placements(after)];
  const nowhere = (document: string): Placement => ({ document, series: null, part: null, label: null });
  const changed = [...new Set([...from.keys(), ...to.keys()])]
    .map((document) => ({ was: from.get(document) ?? nowhere(document), now: to.get(document) ?? nowhere(document) }))
    .filter(({ was, now }) => was.series !== now.series || was.part !== now.part || was.label !== now.label);
  return { was: changed.map(({ was }) => was), now: changed.map(({ now }) => now) };
}

/** Adds posts at the end of a series; the answer takes it back, renumbering the series they came from too. */
export async function addToSeries(series: string, slugs: string[]): Promise<() => Promise<void>> {
  const before = await adminListSeries();
  const parts = before.find((one) => one.slug === series)?.parts.map((part) => part.slug) ?? [];
  await adminSetSeriesParts(series, [...parts, ...slugs]);
  const { was, now } = moved(before, await adminListSeries());
  return async () => {
    await authed("/api/admin/series/placements/restore", { method: "POST", body: JSON.stringify({ expect: now, set: was }) });
  };
}

/** What is looked for across everything written (Author tools → Find and replace). */
export type Search = { find: string; match_capitals: boolean; whole_words: boolean; inside_code: boolean };

export type Hit = { part: "title" | "summary" | "text"; before: string; found: string; after: string };

export type FoundDocument = { slug: string; title: string; kind: string; status: DocStatus; version: string; hits: Hit[] };

export type Found = { documents: FoundDocument[]; more: boolean };

export const adminFindInWriting = (search: Search, drafts: boolean) => post<Found>("/api/admin/find-in-writing", { ...search, drafts });

/** Replaces the ticked hits, by their place in each document's list. */
export const adminReplaceInWriting = (search: Search, replacement: string, documents: { slug: string; version: string; hits: number[] }[]) =>
  post<ManyChanged>("/api/admin/replace-in-writing", { ...search, with: replacement, documents });

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "4 hits in 2 documents", or that there were more than the list holds. */
export function foundInWords({ documents, more }: Found): string {
  const hits = documents.reduce((sum, document) => sum + document.hits.length, 0);
  if (hits === 0) return "no hits";
  return `${more ? "the first " : ""}${count(hits, "hit")} in ${count(documents.length, "document")}`;
}

/** The places that stay as they are: the unticked ones, and those that already read like the replacement. */
export const leftAlone = (found: Found, unticked: ReadonlySet<string>, replacement: string): ReadonlySet<string> =>
  new Set([...unticked, ...found.documents.flatMap(({ slug, hits }) => hits.flatMap((hit, place) => (hit.found === replacement ? [`${slug}:${place}`] : [])))]);

/** The documents with a ticked hit, each with the places of those; `unticked` holds "slug:place". */
export const ticked = (found: Found, unticked: ReadonlySet<string>) =>
  found.documents
    .map((document) => ({ ...document, picked: document.hits.flatMap((_, place) => (unticked.has(`${document.slug}:${place}`) ? [] : [place])) }))
    .filter((document) => document.picked.length > 0);

/** "3 of 4 ticked, in 2 documents. One is live, so readers see it at once." */
export function tickedInWords(found: Found, unticked: ReadonlySet<string>): string {
  const all = found.documents.reduce((sum, document) => sum + document.hits.length, 0);
  const picked = ticked(found, unticked);
  const on = picked.reduce((sum, document) => sum + document.picked.length, 0);
  if (on === 0) return "Nothing is ticked.";
  const live = picked.filter((document) => document.status === "published").length;
  const seen = live === 0 ? "" : live === 1 ? " One is live, so readers see it at once." : ` ${live} are live, so readers see them at once.`;
  return `${on} of ${all} ticked, in ${count(picked.length, "document")}.${seen}`;
}

/** Says what one action did to several documents, with one Undo for all of them; those edited since keep what they hold. */
export const showChanged = (text: string, changed: ManyChanged["changed"], onUndone: () => void, detail?: string) =>
  showUndoToast(
    text,
    async () => {
      const { skipped } = await adminUndoMany(changed);
      if (skipped.length > 0) showToast({ text: `${count(skipped.length, "document")} kept as ${skipped.length === 1 ? "it is" : "they are"}`, detail: `Edited since: ${skipped.map((one) => one.title).join(", ")}` });
      onUndone();
    },
    detail,
  );

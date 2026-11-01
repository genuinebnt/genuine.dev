/**
 * Series-arrangement logic for the admin drag-and-drop UI.
 *
 * Grouping/moving are kept pure and separate from the DnD components so the
 * "what does a drop produce" logic has one source of truth, used by both
 * onDragOver (visual preview) and onDragEnd (committed result), and is
 * unit-testable without a DOM.
 */
import type { AdminItem } from "./admin/types";

export const UNASSIGNED = "__unassigned__";

export type SeriesPart = { slug: string; title: string; part: number; status: string };

/** Groups AdminItem[] into {series slug -> ordered parts}; posts (kind==="post")
 *  in no series land under UNASSIGNED. Parts within a series are sorted
 *  ascending by their stored `part` (not renumbered — that only happens on move). */
export function buildSeriesContainers(rows: AdminItem[]): Map<string, SeriesPart[]> {
  const containers = new Map<string, SeriesPart[]>();
  const unassigned: SeriesPart[] = [];

  for (const row of rows) {
    if (row.kind !== "post") continue;
    const series = row.series;
    const part: SeriesPart = { slug: row.slug, title: row.title, part: series?.part ?? 0, status: row.status };
    if (!series) {
      unassigned.push(part);
      continue;
    }
    const arr = containers.get(series.slug) ?? [];
    arr.push(part);
    containers.set(series.slug, arr);
  }

  for (const arr of containers.values()) arr.sort((a, b) => a.part - b.part);
  unassigned.sort((a, b) => a.title.localeCompare(b.title));
  containers.set(UNASSIGNED, unassigned);

  return containers;
}

/** Series slug -> display name, for the columns' headings. */
export function seriesNames(rows: AdminItem[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const row of rows) if (row.series) names.set(row.series.slug, row.series.name);
  return names;
}

/** Pure: relocates `activeSlug` from container `fromId` to `toId` at `toIndex`,
 *  renumbering both affected containers' `part` fields contiguously (1..n).
 *  UNASSIGNED entries always carry `part: 0` (unused/display-only there).
 *  A no-op (same container, same index) returns the input map unchanged. */
export function moveWithinOrAcross(
  containers: Map<string, SeriesPart[]>,
  activeSlug: string,
  fromId: string,
  toId: string,
  toIndex: number,
): Map<string, SeriesPart[]> {
  const fromArr = containers.get(fromId);
  if (!fromArr) return containers;
  const fromIndex = fromArr.findIndex((p) => p.slug === activeSlug);
  if (fromIndex === -1) return containers;

  if (fromId === toId && fromIndex === toIndex) return containers;

  const next = new Map(containers);
  const nextFrom = [...fromArr];
  const [moved] = nextFrom.splice(fromIndex, 1);

  const nextTo = fromId === toId ? nextFrom : [...(containers.get(toId) ?? [])];
  const clampedIndex = Math.max(0, Math.min(toIndex, nextTo.length));
  nextTo.splice(clampedIndex, 0, moved);

  const renumber = (arr: SeriesPart[], containerId: string): SeriesPart[] =>
    containerId === UNASSIGNED
      ? arr.map((p) => ({ ...p, part: 0 }))
      : arr.map((p, i) => ({ ...p, part: i + 1 }));

  next.set(fromId, renumber(nextFrom, fromId));
  next.set(toId, renumber(nextTo, toId));
  return next;
}

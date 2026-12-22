"use client";

import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useEffect, useRef, useState } from "react";
import { useOptimisticAction } from "../../../hooks/useOptimisticAction";
import {
  adminCreateSeries,
  adminDeleteSeries,
  adminSetSeriesParts,
  adminUpdateSeries,
  failureReason,
  type SeriesFields,
} from "../../../lib/admin/client";
import { groupSeries, withParts, type SeriesGroup } from "../../../lib/adminSeries";
import { type LibraryRow } from "../../../lib/library";
import type { SeriesRecord } from "../../../lib/series";

/** The open form: an existing series by slug, or a new one. */
export type Editing = { slug: string } | "new" | "template" | null;

export type SeriesCollectionProps = {
  series: SeriesRecord[];
  /** Every post, so one in no series can be added to one. */
  posts: LibraryRow[];
  /** Whether a series passes the search and status filter. */
  shown: (group: SeriesGroup<LibraryRow>) => boolean;
  onError: (message: string | null) => void;
  onSaved: () => void;
};

export type SeriesModel = ReturnType<typeof useSeriesCollection>;

/** The Series collection as it stands and the writes on it, shared by the desktop table and the phone's cards. */
export function useSeriesCollection({ series, posts, shown, onError, onSaved }: SeriesCollectionProps) {
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Editing>(null);
  // The series as shown: a move lands here at once and the refetch after the server's answer replaces it.
  const [shownSeries, setShownSeries] = useState(series);
  useEffect(() => setShownSeries(series), [series]);
  const shownNow = useRef(shownSeries);
  useEffect(() => {
    shownNow.current = shownSeries;
  });
  const beforeMove = useRef(new Map<string, SeriesRecord>());
  const reorder = useOptimisticAction<{ slug: string; order: string[] }>({
    keyOf: ({ slug }) => slug,
    apply: ({ slug, order }) => {
      const after = withParts(shownNow.current, slug, order);
      beforeMove.current = new Map(shownNow.current.filter((record, at) => record !== after[at]).map((record) => [record.slug, record]));
      setShownSeries(after);
    },
    send: ({ slug, order }) => adminSetSeriesParts(slug, order),
    rollback: () => setShownSeries((current) => current.map((record) => beforeMove.current.get(record.slug) ?? record)),
    settle: () => {
      onError(null);
      onSaved();
    },
    reasonOf: (error) => failureReason(error, "Nothing changed."),
  });
  const { groups, loose } = groupSeries(shownSeries, posts);
  const visible = groups.filter(shown);

  async function write(change: () => Promise<unknown>, failure: string) {
    try {
      await change();
      onError(null);
    } catch (e) {
      onError(failureReason(e, failure));
    }
    onSaved();
  }

  const setParts = (group: SeriesGroup<LibraryRow>, order: string[]) => reorder.run({ slug: group.series.slug, order });

  async function save(original: SeriesRecord | null, fields: SeriesFields) {
    try {
      if (original) await adminUpdateSeries(original.slug, fields);
      else await adminCreateSeries(fields);
      onError(null);
      setEditing(null);
      onSaved();
    } catch (e) {
      // The form stays open with what was typed, so nothing is lost to a refusal.
      onError(failureReason(e, "Couldn't save the series."));
    }
  }

  async function remove(record: SeriesRecord) {
    if (!(await confirm({ title: `Delete the series "${record.name}"?`, body: "Its parts stay as standalone posts.", confirmLabel: "Delete", danger: true }))) return;
    setEditing(null);
    await write(() => adminDeleteSeries(record.slug), `Couldn't delete "${record.name}".`);
  }

  return { groups, loose, visible, editing, setEditing, reorder, setParts, save, remove, created: () => { setEditing(null); onError(null); onSaved(); } };
}

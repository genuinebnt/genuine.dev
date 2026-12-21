"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { adminGet } from "../../../../lib/admin/client";
import type { AdminItem, EditDoc } from "../../../../lib/admin/types";

type Cached = { stamp: string; doc: EditDoc };

/**
 * The stored documents behind the Calendar's checks and hover previews. A list row carries no summary or
 * cover, so the scheduled posts are read once each (again when their `updated_at` changes), and any other
 * post is read the first time something asks for it.
 */
export function useDocs(items: AdminItem[] | null) {
  const [docs, setDocs] = useState<Record<string, Cached>>({});
  const asked = useRef(new Set<string>());

  const read = useCallback((row: AdminItem) => {
    const mark = `${row.slug}|${row.updated_at}`;
    if (asked.current.has(mark)) return Promise.resolve(null);
    asked.current.add(mark);
    return adminGet(row.slug).then(
      (doc) => {
        setDocs((current) => ({ ...current, [row.slug]: { stamp: row.updated_at, doc } }));
        return doc;
      },
      () => {
        // A failed read is tried again the next time the row is asked for.
        asked.current.delete(mark);
        return null;
      },
    );
  }, []);

  useEffect(() => {
    for (const row of items ?? []) if (row.status === "scheduled") void read(row);
  }, [items, read]);

  const docOf = (row: AdminItem | undefined): EditDoc | null => {
    const cached = row ? docs[row.slug] : undefined;
    return cached && row && cached.stamp === row.updated_at ? cached.doc : null;
  };

  return { docOf, ensure: read };
}

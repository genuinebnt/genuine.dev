"use client";

import { useCallback, useState } from "react";
import { listMedia, type MediaAsset } from "../lib/admin/media";
import { adminTrash, type TrashedItem } from "../lib/admin/trash";

/** What the Library keeps beside its documents. Each is `null` until known, or when it could not be read. */
export type Shelves = { trash: TrashedItem[] | null; images: MediaAsset[] | null };

/** The Library rail's own two cards, Images and Trash; `load` reads them again after a change. */
export function useShelves(): Shelves & { load: () => Promise<unknown> } {
  const [trash, setTrash] = useState<TrashedItem[] | null>(null);
  const [images, setImages] = useState<MediaAsset[] | null>(null);
  const load = useCallback(
    () =>
      Promise.all([
        adminTrash().then(({ items }) => setTrash(items), () => setTrash(null)),
        listMedia().then(setImages, () => setImages(null)),
      ]),
    [],
  );
  return { trash, images, load };
}

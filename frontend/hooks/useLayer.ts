"use client";

import { useCallback, useEffect, useRef } from "react";
import { openLayer, type LayerHandle } from "../lib/layerHistory";

/**
 * Makes an overlay a history layer while `open`: the phone's Back (or a history jump) calls `onClose`,
 * and closing it any other way pops the entry it pushed. See `lib/layerHistory.ts`.
 * To navigate from inside the overlay, wait for the returned function, which closes it (or for `closeTopLayer`).
 */
export function useLayer(open: boolean, onClose: () => void): () => Promise<void> {
  const latestClose = useRef(onClose);
  const handle = useRef<LayerHandle | null>(null);
  useEffect(() => {
    latestClose.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    if (!handle.current?.revive()) handle.current = openLayer(() => latestClose.current());
    const mine = handle.current;
    return () => mine.release();
  }, [open]);

  return useCallback(() => handle.current?.leave() ?? Promise.resolve(), []);
}

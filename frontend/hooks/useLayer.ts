"use client";

import { useCallback, useEffect, useRef } from "react";
import { openLayer, type LayerHandle } from "../lib/layerHistory";

/**
 * Makes an overlay a history layer while `open`: the phone's Back (or a history jump) calls `onClose`,
 * and closing it any other way pops the entry it pushed. See `lib/layerHistory.ts`.
 *
 * `dismiss` pops the entry at once and resolves when that is done: await it before navigating from inside the overlay.
 */
export function useLayer(open: boolean, onClose: () => void) {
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

  const dismiss = useCallback(() => handle.current?.dismiss() ?? Promise.resolve(), []);
  return { dismiss };
}
